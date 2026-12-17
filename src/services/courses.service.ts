// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Courses Service (Connected to Express API)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface CourseDTO {
  title: string;
  description?: string;
  category?: string;
  price: number;
  max_students?: number;
  duration_hours?: number;
  workload_hours?: number;
}

export interface StudentEnrollmentDTO {
  student_name: string;
  student_phone: string;
  student_email?: string;
  paid_amount?: number;
}

export interface CourseEnrollment {
  id: string;
  student_name: string;
  student_phone: string;
  student_email?: string | null;
  total_amount_cents: number;
  paid_amount_cents: number;
  status: string;
  created_at: string;
}

export interface Course {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  price_cents: number;
  max_students: number;
  duration_hours: number;
  created_at: string;
  enrollments: CourseEnrollment[];
}

export const coursesService = {
  async getAll(): Promise<Course[]> {
    return await apiClient.get<Course[]>('/courses');
  },

  async create(dto: CourseDTO): Promise<Course> {
    return await apiClient.post<Course>('/courses', {
      ...dto,
      duration_hours: dto.duration_hours ?? dto.workload_hours ?? 16,
    });
  },

  async update(id: string, dto: Partial<CourseDTO>): Promise<Course> {
    return await apiClient.put<Course>(`/courses/${id}`, dto);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/courses/${id}`);
  },

  async enrollStudent(courseId: string, dto: StudentEnrollmentDTO): Promise<CourseEnrollment> {
    return await apiClient.post<CourseEnrollment>(`/courses/${courseId}/enroll`, dto);
  },

  async updateEnrollment(
    courseId: string,
    enrollmentId: string,
    payload: { status?: string; certificate_issued?: boolean }
  ): Promise<CourseEnrollment> {
    return await apiClient.put<CourseEnrollment>(`/courses/${courseId}/enrollments/${enrollmentId}`, payload);
  },
};
