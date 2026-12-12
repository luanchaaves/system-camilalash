// ========================================================================
// BEAUTY STUDIO OS 2.0 — CURSOS & FORMAÇÃO LASH DESIGNER ACADEMY
// Page: Cursos.tsx
// ========================================================================

import React, { useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  Users,
  Award,
  Calendar,
  DollarSign,
  Plus,
  CheckCircle2,
  Clock
} from 'lucide-react';

interface Course {
  id: string;
  title: string;
  category: string;
  workloadHours: number;
  priceCents: number;
  maxStudents: number;
  enrolledCount: number;
  nextCohortDate: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
}

interface Student {
  id: string;
  name: string;
  phone: string;
  courseTitle: string;
  cohortDate: string;
  paymentStatus: 'PAID' | 'PARTIAL' | 'PENDING';
  certificateIssued: boolean;
}

export const Cursos: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'COURSES' | 'STUDENTS'>('COURSES');

  const [courses] = useState<Course[]>([
    {
      id: '1',
      title: 'Master Lash VIP — Formação do Zero ao Avançado',
      category: 'Iniciante ao Avançado',
      workloadHours: 24,
      priceCents: 185000, // R$ 1.850,00
      maxStudents: 6,
      enrolledCount: 5,
      nextCohortDate: '2026-04-10',
      status: 'OPEN'
    },
    {
      id: '2',
      title: 'Especialização em Retenção Extrema & Visagismo',
      category: 'Aperfeiçoamento',
      workloadHours: 12,
      priceCents: 95000, // R$ 950,00
      maxStudents: 4,
      enrolledCount: 4,
      nextCohortDate: '2026-03-22',
      status: 'IN_PROGRESS'
    },
    {
      id: '3',
      title: 'Workshop Efeito Molhado, Fox Eyes & Tendências',
      category: 'Tendências',
      workloadHours: 8,
      priceCents: 65000, // R$ 650,00
      maxStudents: 8,
      enrolledCount: 3,
      nextCohortDate: '2026-05-05',
      status: 'OPEN'
    }
  ]);

  const [students] = useState<Student[]>([
    {
      id: '1',
      name: 'Juliana Alcantara',
      phone: '(11) 98111-2233',
      courseTitle: 'Master Lash VIP — Formação do Zero ao Avançado',
      cohortDate: '2026-04-10',
      paymentStatus: 'PAID',
      certificateIssued: false
    },
    {
      id: '2',
      name: 'Karina Toledo',
      phone: '(11) 97222-3344',
      courseTitle: 'Master Lash VIP — Formação do Zero ao Avançado',
      cohortDate: '2026-04-10',
      paymentStatus: 'PARTIAL',
      certificateIssued: false
    },
    {
      id: '3',
      name: 'Renata Albuquerque',
      phone: '(11) 96333-4455',
      courseTitle: 'Especialização em Retenção Extrema & Visagismo',
      cohortDate: '2026-03-22',
      paymentStatus: 'PAID',
      certificateIssued: true
    }
  ]);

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
          <button className="btn-primary text-xs flex items-center gap-2">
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
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Alunas Formadas</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">48</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Certificados Emitidos</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">46</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Faturamento Educacional</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">R$ 15.400,00</div>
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
          Alunas Matriculadas & Certificados ({students.length})
        </button>
      </div>

      {/* Tab 1: Cursos */}
      {activeTab === 'COURSES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map(course => (
            <div key={course.id} className="card p-5 space-y-4 flex flex-col justify-between hover:border-gold-400 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gold-100 dark:bg-gold-950/60 text-gold-700 dark:text-gold-300">
                    {course.category}
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    course.status === 'OPEN'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}>
                    {course.status === 'OPEN' ? 'Inscrições Abertas' : 'Em Andamento'}
                  </span>
                </div>

                <h3 className="font-serif font-bold text-base text-studio-text dark:text-champagne-100">
                  {course.title}
                </h3>

                <div className="space-y-1.5 text-xs text-studio-muted dark:text-champagne-400 pt-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-gold-500" />
                    <span>Carga Horária: <strong>{course.workloadHours} horas</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-gold-500" />
                    <span>Próxima Turma: <strong>{new Date(course.nextCohortDate).toLocaleDateString('pt-BR')}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-gold-500" />
                    <span>Vagas: <strong>{course.enrolledCount} / {course.maxStudents} alunas</strong></span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-studio-muted dark:text-champagne-400 block">Investimento:</span>
                  <span className="text-lg font-bold text-gold-600 dark:text-gold-400">
                    R$ {(course.priceCents / 100).toFixed(2)}
                  </span>
                </div>
                <button className="btn-secondary text-xs py-1.5 px-3">
                  Gerenciar Turma
                </button>
              </div>
            </div>
          ))}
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
                  <th className="pb-3 font-semibold">Curso & Turma</th>
                  <th className="pb-3 font-semibold text-center">Status Pagamento</th>
                  <th className="pb-3 font-semibold text-center">Certificado Oficial</th>
                  <th className="pb-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100 dark:divide-studio-darkBorder">
                {students.map(student => (
                  <tr key={student.id} className="hover:bg-champagne-50/50 dark:hover:bg-studio-darkBg/50">
                    <td className="py-3 font-medium text-studio-text dark:text-champagne-200">
                      {student.name}
                    </td>
                    <td className="py-3 text-studio-muted dark:text-champagne-400">{student.phone}</td>
                    <td className="py-3 text-studio-text dark:text-champagne-300">
                      <div>{student.courseTitle}</div>
                      <span className="text-[10px] text-studio-muted">{student.cohortDate}</span>
                    </td>
                    <td className="py-3 text-center">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        student.paymentStatus === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}>
                        {student.paymentStatus === 'PAID' ? 'Quitado' : 'Entrada Paga'}
                      </span>
                    </td>
                    <td className="py-3 text-center">
                      {student.certificateIssued ? (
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
                    <td className="py-3 text-right">
                      <button className="text-xs font-bold text-gold-600 dark:text-gold-400 hover:underline">
                        Ver Detalhes
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
