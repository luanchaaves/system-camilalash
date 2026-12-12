// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO 2.0 (BEAUTY STUDIO OS)
// Router: AppRoutes.tsx
// ========================================================================

import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { Login } from '../pages/Login';
import { Dashboard } from '../pages/Dashboard';
import { Agenda } from '../pages/Agenda';
import { Clientes } from '../pages/Clientes';
import { Prontuario } from '../pages/Prontuario';
import { Servicos } from '../pages/Servicos';
import { Estoque } from '../pages/Estoque';
import { Precificacao } from '../pages/Precificacao';
import { Fidelidade } from '../pages/Fidelidade';
import { Cursos } from '../pages/Cursos';
import { Financeiro } from '../pages/Financeiro';
import { Relatorios } from '../pages/Relatorios';
import { Configuracoes } from '../pages/Configuracoes';
import { PublicBooking } from '../pages/PublicBooking';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Rota Pública de Agendamento Online da Cliente */}
      <Route path="/agendar" element={<PublicBooking />} />

      {/* Rota de Autenticação */}
      <Route path="/login" element={<Login />} />

      {/* Rotas Administrativas e Operacionais */}
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="prontuario" element={<Prontuario />} />
        <Route path="servicos" element={<Servicos />} />
        <Route path="estoque" element={<Estoque />} />
        <Route path="precificacao" element={<Precificacao />} />
        <Route path="fidelidade" element={<Fidelidade />} />
        <Route path="cursos" element={<Cursos />} />
        <Route path="financeiro" element={<Financeiro />} />
        <Route path="relatorios" element={<Relatorios />} />
        <Route path="configuracoes" element={<Configuracoes />} />
      </Route>

      {/* Redirecionamento Padrão */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
