// ========================================================================
// BEAUTY STUDIO OS 2.0 — COURSES & MENTORSHIPS ROUTES
// Transactional Enrollment, Capacity Validation, Full CRUD & Audit
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/courses - List courses and student enrollments
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const courses = await prisma.course.findMany({
      where: { organization_id: orgId },
      include: {
        enrollments: {
          orderBy: { created_at: 'desc' },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    res.json(courses);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar cursos.' });
  }
});

// POST /api/courses - Create Course
router.post('/', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.title || !String(body.title).trim()) {
      return res.status(400).json({ error: 'Título do curso é obrigatório.' });
    }

    const price = Number(body.price ?? 0);
    const maxStudents = Number(body.max_students ?? 4);
    const durationHours = Number(body.duration_hours ?? body.workload_hours ?? 16);

    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(maxStudents) || maxStudents < 1 || !Number.isFinite(durationHours) || durationHours < 1) {
      return res.status(400).json({ error: 'Verifique preço, número de vagas e carga horária do curso.' });
    }

    const course = await prisma.course.create({
      data: {
        organization_id: orgId,
        title: String(body.title).trim(),
        description: body.description || '',
        category: body.category || 'Iniciante',
        price_cents: Math.round(price * 100),
        max_students: maxStudents,
        duration_hours: Math.round(durationHours),
      },
      include: { enrollments: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'course', course.id, 'CREATE', null, course, req);
    res.status(201).json(course);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao cadastrar curso.' });
  }
});

// PUT /api/courses/:id - Update Course
router.put('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    const existing = await prisma.course.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Curso não encontrado.' });

    const durationRaw = body.duration_hours ?? body.workload_hours;
    const updated = await prisma.course.update({
      where: { id },
      data: {
        title: body.title !== undefined ? String(body.title).trim() : undefined,
        description: body.description !== undefined ? body.description : undefined,
        category: body.category !== undefined ? body.category : undefined,
        price_cents: body.price !== undefined ? Math.max(0, Math.round(Number(body.price) * 100)) : undefined,
        max_students: body.max_students !== undefined ? Math.max(1, Number(body.max_students)) : undefined,
        duration_hours: durationRaw !== undefined ? Math.max(1, Math.round(Number(durationRaw))) : undefined,
        is_active: typeof body.is_active === 'boolean' ? body.is_active : undefined,
      },
      include: { enrollments: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'course', id, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar curso.' });
  }
});

// DELETE /api/courses/:id - Delete Course
router.delete('/:id', authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.course.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Curso não encontrado.' });

    await prisma.course.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'course', id, 'DELETE', existing, null, req);
    res.json({ message: 'Curso excluído com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir curso.' });
  }
});

// POST /api/courses/:id/enroll - Transactional Student Enrollment with Capacity Check
router.post('/:id/enroll', authorize('OWNER', 'ADMIN', 'MANAGER', 'RECEPTIONIST'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.student_name || !body.student_phone) {
      return res.status(400).json({ error: 'Nome e telefone da aluna são obrigatórios.' });
    }

    const paidAmount = Number(body.paid_amount ?? 0);
    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
      return res.status(400).json({ error: 'Valor pago não pode ser negativo.' });
    }

    const lockKey = `course_enroll:${orgId}:${id}`;
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const course = await tx.course.findFirst({
        where: { id, organization_id: orgId },
        include: { enrollments: { where: { status: { not: 'CANCELLED' } } } },
      });
      if (!course) return { error: 'Curso não encontrado.', status: 404 };

      if (course.enrollments.length >= course.max_students) {
        return { error: `Turma lotada (${course.max_students} vagas preenchidas).`, status: 400 };
      }

      const totalCents = course.price_cents;
      const paidCents = Math.round(paidAmount * 100);
      if (paidCents > totalCents) {
        return { error: 'Valor pago não pode exceder o valor total do curso.', status: 400 };
      }

      const enrollment = await tx.courseEnrollment.create({
        data: {
          organization_id: orgId,
          course_id: course.id,
          student_name: String(body.student_name).trim(),
          student_phone: String(body.student_phone).trim(),
          student_email: body.student_email || null,
          total_amount_cents: totalCents,
          paid_amount_cents: paidCents,
          status: paidCents >= totalCents ? 'CONFIRMED' : 'ENROLLED',
        },
      });

      if (paidCents > 0) {
        await tx.financialEntry.create({
          data: {
            organization_id: orgId,
            description: `Matrícula Curso: ${course.title} — ${enrollment.student_name}`,
            category: 'COURSE',
            amount_cents: paidCents,
            date: new Date(),
            status: 'RECEIVED',
          },
        });
      }

      return { status: 201, enrollment };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'course_enrollment', result.enrollment.id, 'CREATE', null, result.enrollment, req);
    res.status(201).json(result.enrollment);
  } catch (err) {
    console.error('[COURSE_ENROLL_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao matricular aluna.' });
  }
});

// PUT /api/courses/:id/enrollments/:enrollmentId - Update enrollment status/certificate
router.put('/:id/enrollments/:enrollmentId', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id, enrollmentId } = req.params;
    const orgId = req.user.organizationId;
    const { status, certificate_issued } = req.body || {};

    const existing = await prisma.courseEnrollment.findFirst({
      where: { id: enrollmentId, course_id: id, organization_id: orgId },
    });
    if (!existing) return res.status(404).json({ error: 'Matrícula não encontrada.' });

    const updated = await prisma.courseEnrollment.update({
      where: { id: enrollmentId },
      data: {
        ...(status ? { status } : {}),
        ...(typeof certificate_issued === 'boolean' ? { certificate_issued } : {}),
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'course_enrollment', enrollmentId, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar matrícula.' });
  }
});

export default router;
