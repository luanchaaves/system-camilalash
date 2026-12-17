// ========================================================================
// BEAUTY STUDIO OS 2.0 — CURSOS & FORMAÇÃO LASH DESIGNER ACADEMY
// Page: Cursos.tsx (Connected to Express & PostgreSQL API)
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  BookOpen,
  Users,
  Award,
  DollarSign,
  Plus,
  CheckCircle2,
  Clock,
  Loader2,
} from 'lucide-react';
import { coursesService, Course } from '../services/courses.service';
import { toast } from 'sonner';

export const Cursos: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'COURSES' | 'STUDENTS'>('COURSES');
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [managingCourse, setManagingCourse] = useState<Course | null>(null);
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPaid, setStudentPaid] = useState('0');
  const [isEnrolling, setIsEnrolling] = useState(false);

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingCourse || !studentName.trim() || !studentPhone.trim()) return;
    setIsEnrolling(true);
    try {
      await coursesService.enrollStudent(managingCourse.id, {
        student_name: studentName.trim(),
        student_phone: studentPhone.trim(),
        student_email: studentEmail.trim() || undefined,
        paid_amount: Number(studentPaid) || 0,
      });
      toast.success(`Aluna ${studentName} matriculada com sucesso!`);
      setStudentName('');
      setStudentPhone('');
      setStudentEmail('');
      setStudentPaid('0');
      setManagingCourse(null);
      await loadCourses();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao matricular aluna.');
    } finally {
      setIsEnrolling(false);
    }
  };

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Iniciante ao Avançado');
  const [workloadHours, setWorkloadHours] = useState(16);
  const [price, setPrice] = useState(1200);
  const [maxStudents, setMaxStudents] = useState(4);
  const [description, setDescription] = useState('');

  const loadCourses = async () => {
    setIsLoading(true);
    try {
      const data = await coursesService.getAll();
      setCourses(data);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar cursos.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const newCourse = await coursesService.create({
        title: title.trim(),
        category,
        workload_hours: Number(workloadHours),
        price: Number(price),
        max_students: Number(maxStudents),
        description: description.trim(),
      });

      toast.success('Curso criado com sucesso!');
      setCourses([newCourse, ...courses]);
      setIsModalOpen(false);
      setTitle('');
      setDescription('');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao criar curso.');
    }
  };

  const allEnrollments = courses.flatMap((c) =>
    (c.enrollments || []).map((e) => ({
      ...e,
      courseTitle: c.title,
    }))
  );

  const totalRevenue = allEnrollments.reduce((acc, curr) => acc + (curr.paid_amount_cents || 0) / 100, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2">
            <GraduationCap className="w-7 h-7 text-gold-500" />
            Lash Academy — Cursos & Certificações
          </h1>
          <p className="text-sm text-studio-muted dark:text-champagne-400">
            Gerencie turmas presenciais e VIPs, matrículas de alunas, controle financeiro de cursos e emissão de certificados.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsModalOpen(true)}
            className="btn-primary text-xs flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Criar Nova Turma / Curso
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold-100 dark:bg-gold-900/40 text-gold-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Turmas Ativas</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">{courses.length}</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Alunas Matriculadas</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">{allEnrollments.length}</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Certificados Emitidos</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">
              {allEnrollments.filter((e) => e.status === 'CONFIRMED' || e.status === 'COMPLETED').length}
            </div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Faturamento Cursos</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">
              R$ {totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-champagne-300 dark:border-studio-darkBorder gap-6">
        <button
          onClick={() => setActiveTab('COURSES')}
          className={`pb-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'COURSES'
              ? 'border-gold-500 text-gold-600 dark:text-gold-400'
              : 'border-transparent text-studio-muted dark:text-champagne-400 hover:text-studio-text'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Turmas & Cursos Oferecidos
        </button>

        <button
          onClick={() => setActiveTab('STUDENTS')}
          className={`pb-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'STUDENTS'
              ? 'border-gold-500 text-gold-600 dark:text-gold-400'
              : 'border-transparent text-studio-muted dark:text-champagne-400 hover:text-studio-text'
          }`}
        >
          <Users className="w-4 h-4" />
          Alunas Matriculadas & Certificados ({allEnrollments.length})
        </button>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-studio-muted flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-gold-500" />
          <p className="text-xs">Carregando cursos e matrículas...</p>
        </div>
      ) : (
        <>
          {/* Tab 1: Cursos */}
          {activeTab === 'COURSES' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((course) => {
                const enrolledCount = course.enrollments?.length || 0;
                const priceBrl = (course.price_cents || 0) / 100;
                return (
                  <div
                    key={course.id}
                    className="card p-5 space-y-4 flex flex-col justify-between hover:border-gold-400 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gold-100 dark:bg-gold-950/60 text-gold-700 dark:text-gold-300">
                          {course.category}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Inscrições Abertas
                        </span>
                      </div>

                      <h3 className="font-serif font-bold text-base text-studio-text dark:text-champagne-100">
                        {course.title}
                      </h3>

                      <div className="space-y-1.5 text-xs text-studio-muted dark:text-champagne-400 pt-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-gold-500" />
                          <span>
                            Carga Horária: <strong>{course.duration_hours} horas</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="w-3.5 h-3.5 text-gold-500" />
                          <span>
                            Vagas: <strong>{enrolledCount} / {course.max_students} alunas</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-studio-muted dark:text-champagne-400 block">
                          Investimento:
                        </span>
                        <span className="text-lg font-bold text-gold-600 dark:text-gold-400">
                          R$ {priceBrl.toFixed(2)}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setManagingCourse(course);
                          setStudentPaid(String((course.price_cents || 0) / 100));
                        }}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        Matricular / Turma
                      </button>
                    </div>
                  </div>
                );
              })}

              {courses.length === 0 && (
                <div className="col-span-full p-12 text-center text-studio-muted">
                  Nenhum curso cadastrado no momento.
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Alunas */}
          {activeTab === 'STUDENTS' && (
            <div className="card p-6 space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-champagne-200 dark:border-studio-darkBorder text-studio-muted dark:text-champagne-400">
                      <th className="pb-3 font-semibold">Nome da Aluna</th>
                      <th className="pb-3 font-semibold">Contato</th>
                      <th className="pb-3 font-semibold">Curso Matriculado</th>
                      <th className="pb-3 font-semibold text-center">Status Pagamento</th>
                      <th className="pb-3 font-semibold text-center">Certificado Oficial</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-champagne-100 dark:divide-studio-darkBorder">
                    {allEnrollments.map((student) => (
                      <tr
                        key={student.id}
                        className="hover:bg-champagne-50/50 dark:hover:bg-studio-darkBg/50"
                      >
                        <td className="py-3 font-medium text-studio-text dark:text-champagne-200">
                          {student.student_name}
                        </td>
                        <td className="py-3 text-studio-muted dark:text-champagne-400">
                          {student.student_phone}
                        </td>
                        <td className="py-3 text-studio-text dark:text-champagne-300">
                          <div>{student.courseTitle}</div>
                          <span className="text-[10px] text-studio-muted">
                            Matriculada em {new Date(student.created_at).toLocaleDateString('pt-BR')}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              student.status === 'CONFIRMED'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {student.status === 'CONFIRMED' ? 'Quitado' : 'Parcial / Pendente'}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          {student.status === 'CONFIRMED' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Emitido & Assinado
                            </span>
                          ) : (
                            <span className="text-[10px] text-studio-muted dark:text-champagne-400">
                              Pendente de Conclusão
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {allEnrollments.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-studio-muted">
                          Nenhuma aluna matriculada no momento.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Add Course */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-studio-darkCard border border-champagne-300 dark:border-studio-darkBorder p-6 shadow-2xl">
            <h2 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100 mb-4">
              Cadastrar Novo Curso
            </h2>

            <form onSubmit={handleCreateCourse} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Título do Curso *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Ex: Master Lash VIP — Formação Completa"
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  >
                    <option value="Iniciante ao Avançado">Iniciante ao Avançado</option>
                    <option value="Aperfeiçoamento">Aperfeiçoamento</option>
                    <option value="Tendências & Efeitos">Tendências & Efeitos</option>
                    <option value="Mentoria VIP">Mentoria VIP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Carga Horária (h)
                  </label>
                  <input
                    type="number"
                    value={workloadHours}
                    onChange={(e) => setWorkloadHours(Number(e.target.value))}
                    min={4}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Preço (R$)
                  </label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    min={100}
                    step="10"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Vagas Máximas
                  </label>
                  <input
                    type="number"
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(Number(e.target.value))}
                    min={1}
                    max={20}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Descrição do Curso
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Conteúdo programático, material incluso, etc."
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-champagne-300 text-xs font-semibold text-studio-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 text-white text-xs font-semibold shadow-lux"
                >
                  Salvar Curso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Matricular Aluna / Gerenciar Turma */}
      {managingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100">
                Matricular Aluna — {managingCourse.title}
              </h2>
              <p className="text-xs text-studio-muted">
                Vagas ocupadas: {managingCourse.enrollments?.length || 0} / {managingCourse.max_students}
              </p>
            </div>
            <form onSubmit={handleEnrollStudent} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Nome da Aluna *</label>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ex: Larissa Souza"
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Valor Pago (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={studentPaid}
                    onChange={(e) => setStudentPaid(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">E-mail (Opcional)</label>
                <input
                  type="email"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  placeholder="aluna@email.com"
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManagingCourse(null)} className="btn-secondary text-xs">
                  Cancelar
                </button>
                <button type="submit" disabled={isEnrolling} className="btn-primary text-xs">
                  {isEnrolling ? 'Matriculando...' : 'Confirmar Matrícula'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cursos;
