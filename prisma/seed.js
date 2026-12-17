// ========================================================================
// BEAUTY STUDIO OS 2.0 — IDEMPOTENT OFFICIAL CATALOG SEED
// Preserves Owner Edits — Safe to Run Multiple Times in Production
// Usage: npm run db:seed
// ========================================================================

import 'dotenv/config';
import prisma from '../server/lib/prisma.js';

const OFFICIAL_SERVICES = [
  {
    name: 'Volume Cristal',
    description: 'Extensão de cílios clássica e delicada com efeito natural e elegante.',
    price_cents: 12000,
    maintenance_price_cents: 7500,
    duration_minutes: 120,
    maintenance_duration_minutes: 90,
    display_order: 1,
  },
  {
    name: 'Volume Esmeralda',
    description: 'Fios tecnológicos em formato Y com preenchimento equilibrado e leveza.',
    price_cents: 12500,
    maintenance_price_cents: 8000,
    duration_minutes: 120,
    maintenance_duration_minutes: 90,
    display_order: 2,
  },
  {
    name: 'Volume Jade',
    description: 'Efeito marcante com fios tecnológicos de alta retenção e acabamento acetinado.',
    price_cents: 13500,
    maintenance_price_cents: 8500,
    duration_minutes: 120,
    maintenance_duration_minutes: 90,
    display_order: 3,
  },
  {
    name: 'Volume Rubi',
    description: 'Volume expressivo e sofisticado, ideal para quem busca olhar intenso.',
    price_cents: 14500,
    maintenance_price_cents: 9000,
    duration_minutes: 150,
    maintenance_duration_minutes: 90,
    display_order: 4,
  },
  {
    name: 'Volume Pérola VIP',
    description: 'Técnica assinatura premium com máxima densidade, maciez e personalização de visagismo.',
    price_cents: 15000,
    maintenance_price_cents: 9500,
    duration_minutes: 150,
    maintenance_duration_minutes: 90,
    display_order: 5,
  },
];

async function main() {
  console.log('Iniciando seed idempotente do catálogo oficial Camila Rodrigues Beauty Studio...');

  // 1. Garante organização principal sem sobrescrever edições existentes
  let org = await prisma.organization.findUnique({ where: { slug: 'camilalash' } });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: 'Camila Rodrigues Beauty Studio',
        slug: 'camilalash',
        phone: '(11) 94107-0247',
        whatsapp: '11941070247',
        email: 'contato@camilarodriguesbeauty.com.br',
        website: 'https://camilalash.luanchaves.com.br',
      },
    });
    console.log(`Organização criada: ${org.name} (${org.id})`);
  } else {
    console.log(`Organização preservada: ${org.name} (${org.id})`);
  }

  // 2. Categoria principal (idempotente)
  let lashCategory = await prisma.serviceCategory.findFirst({
    where: { organization_id: org.id, name: 'Extensão de Cílios' },
  });
  if (!lashCategory) {
    lashCategory = await prisma.serviceCategory.create({
      data: {
        organization_id: org.id,
        name: 'Extensão de Cílios',
        description: 'Procedimentos exclusivos de Lash Design',
        display_order: 1,
        is_active: true,
      },
    });
  }

  // 3. Os 5 procedimentos oficiais (somente cria se não existir — preserva preços editados pela proprietária!)
  for (const srv of OFFICIAL_SERVICES) {
    const existing = await prisma.service.findFirst({
      where: { organization_id: org.id, name: srv.name },
    });
    if (!existing) {
      await prisma.service.create({
        data: {
          organization_id: org.id,
          category_id: lashCategory.id,
          name: srv.name,
          description: srv.description,
          price_cents: srv.price_cents,
          maintenance_price_cents: srv.maintenance_price_cents,
          duration_minutes: srv.duration_minutes,
          maintenance_duration_minutes: srv.maintenance_duration_minutes,
          maintenance_interval_days: 21,
          display_order: srv.display_order,
          is_active: true,
          is_public_booking: true,
        },
      });
      console.log(`  [+] Serviço criado: ${srv.name}`);
    } else {
      console.log(`  [=] Serviço preservado: ${srv.name}`);
    }
  }

  // 4. Automações WhatsApp padrão (desabilitadas por padrão até configurar provedor real)
  const defaultAutomations = [
    {
      template_type: 'BOOKING_CONFIRMATION',
      message_template: 'Olá {cliente}! Seu horário para {servico} foi agendado para {data} às {hora}.',
      timing_hours: 0,
    },
    {
      template_type: 'REMINDER_24H',
      message_template: 'Olá {cliente}! Lembrando do seu atendimento amanhã às {hora} no Camila Rodrigues Beauty Studio.',
      timing_hours: 24,
    },
    {
      template_type: 'MAINTENANCE_REMINDER',
      message_template: 'Olá {cliente}! Está chegando a hora da sua manutenção de cílios. Deseja reservar seu horário?',
      timing_hours: 504,
    },
  ];

  for (const auto of defaultAutomations) {
    await prisma.whatsAppAutomation.upsert({
      where: {
        organization_id_template_type: {
          organization_id: org.id,
          template_type: auto.template_type,
        },
      },
      update: {},
      create: {
        organization_id: org.id,
        template_type: auto.template_type,
        message_template: auto.message_template,
        timing_hours: auto.timing_hours,
        is_enabled: false,
      },
    });
  }

  console.log('Seed idempotente finalizado com sucesso!');
}

main()
  .catch((err) => {
    console.error('[SEED_ERROR]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
