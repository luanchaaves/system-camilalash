// ========================================================================
// BEAUTY STUDIO OS 2.0 — COURSES & MENTORSHIPS ROUTES
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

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
router.post('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body;

    const course = await prisma.course.create({
      data: {
        organization_id: orgId,
        title: body.title,
        description: body.description || '',
        category: body.category || 'Iniciante',
        price_cents: Math.round(Number(body.price || 0) * 100),
        max_students: Number(body.max_students || 4),
        duration_hours: Number(body.duration_hours || 16),
      },
    });

    res.status(201).json(course);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao cadastrar curso.' });
  }
});

// POST /api/courses/:id/enroll - Enroll Student
router.post('/:id/enroll', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body;

    const course = await prisma.course.findFirst({ where: { id, organization_id: orgId } });
    if (!course) return res.status(404).json({ error: 'Curso não encontrado.' });

    const totalCents = course.price_cents;
    const paidCents = Math.round(Number(body.paid_amount || 0) * 100);

    const enrollment = await prisma.courseEnrollment.create({
      data: {
        organization_id: orgId,
        course_id: course.id,
        student_name: body.student_name,
        student_phone: body.student_phone,
        student_email: body.student_email || null,
        total_amount_cents: totalCents,
        paid_amount_cents: paidCents,
        status: paidCents >= totalCents ? 'CONFIRMED' : 'ENROLLED',
      },
    });

    // Se houve pagamento no ato da matrícula, criar entrada financeira
    if (paidCents > 0) {
      await prisma.financialEntry.create({
        data: {
          organization_id: orgId,
          description: `Matrícula Curso: ${course.title} — ${body.student_name}`,
          category: 'COURSE',
          amount_cents: paidCents,
          date: new Date(),
          status: 'RECEIVED',
        },
      });
    }

    res.status(201).json(enrollment);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao matricular aluna.' });
  }
});

export default router;
