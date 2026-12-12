// ========================================================================
// BEAUTY STUDIO OS 2.0 — PRISMA SEED SCRIPT
// Populates Official Studio Data, Core Services & Production Settings
// ========================================================================

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed for Camila Rodrigues Beauty Studio...');

  // 1. Create Default Organization
  const org = await prisma.organization.upsert({
    where: { slug: 'camilalash' },
    update: {},
    create: {
      name: 'Camila Rodrigues Beauty Studio',
      slug: 'camilalash',
      logo_url: '/monograma_cr.svg',
      address: 'Rua Cristiano Angeli, 1514 A — Bairro Assunção, São Bernardo do Campo - SP',
      phone: '(11) 94107-0247',
      whatsapp: '11941070247',
      instagram: '@lashcamilarodrigues',
      email: 'contato@camilarodriguesbeauty.com.br',
      website: 'https://camilarodriguesbeauty.netlify.app/',
      business_hours: {
        mon: { isOpen: true, open: '09:00', close: '19:00', lunchStart: '12:00', lunchEnd: '13:00' },
        tue: { isOpen: true, open: '09:00', close: '19:00', lunchStart: '12:00', lunchEnd: '13:00' },
        wed: { isOpen: true, open: '09:00', close: '19:00', lunchStart: '12:00', lunchEnd: '13:00' },
        thu: { isOpen: true, open: '09:00', close: '19:00', lunchStart: '12:00', lunchEnd: '13:00' },
        fri: { isOpen: true, open: '09:00', close: '19:00', lunchStart: '12:00', lunchEnd: '13:00' },
        sat: { isOpen: true, open: '09:00', close: '17:00', lunchStart: '12:00', lunchEnd: '13:00' },
        sun: { isOpen: false, open: '09:00', close: '18:00' },
      },
      cancellation_policy: 'Cancelamentos e reagendamentos devem ser solicitados com pelo menos 24h de antecedência para liberação de horário.',
    },
  });

  // 2. Create Default Owner Admin User (Camila)
  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD || 'Camila@2026', salt);

  const admin = await prisma.user.upsert({
    where: { email: 'contato@camilarodriguesbeauty.com.br' },
    update: { organization_id: org.id },
    create: {
      organization_id: org.id,
      email: 'contato@camilarodriguesbeauty.com.br',
      full_name: 'Camila Rodrigues',
      password_hash: passwordHash,
      role: 'OWNER',
      phone: '(11) 94107-0247',
      is_active: true,
    },
  });

  // 3. Service Categories
  const catLash = await prisma.serviceCategory.create({
    data: {
      organization_id: org.id,
      name: 'Extensão de Cílios',
      description: 'Técnicas exclusivas de visagismo e alta retenção',
      display_order: 1,
    },
  });

  const catBrows = await prisma.serviceCategory.create({
    data: {
      organization_id: org.id,
      name: 'Sobrancelhas & Visagismo',
      description: 'Design personalizado, Brow Lamination e Epilação',
      display_order: 2,
    },
  });

  const catCourse = await prisma.serviceCategory.create({
    data: {
      organization_id: org.id,
      name: 'Cursos & Mentorias',
      description: 'Capacitação profissional VIP e aperfeiçoamento',
      display_order: 3,
    },
  });

  // 4. Official Core Services
  const officialServices = [
    {
      name: 'Volume Cristal',
      description: 'Efeito clássico, sutil e elegante. Realça a curvatura natural dos fios com extrema delicadeza.',
      price_cents: 12000, // R$ 120.00
      duration_minutes: 120,
      maintenance_price_cents: 7500, // R$ 75.00
      maintenance_duration_minutes: 90,
      maintenance_interval_days: 21,
      cost_price_cents: 1800,
      min_deposit_cents: 3000,
      category_id: catLash.id,
      display_order: 1,
    },
    {
      name: 'Volume Esmeralda',
      description: 'Volume leve e refinado para o dia a dia. Acabamento sedoso e preenchimento uniforme.',
      price_cents: 12500, // R$ 125.00
      duration_minutes: 120,
      maintenance_price_cents: 8000, // R$ 80.00
      maintenance_duration_minutes: 90,
      maintenance_interval_days: 21,
      cost_price_cents: 2000,
      min_deposit_cents: 3000,
      category_id: catLash.id,
      display_order: 2,
    },
    {
      name: 'Volume Jade',
      description: 'Volume intermediário com preenchimento harmonioso e olhar expressivo.',
      price_cents: 13500, // R$ 135.00
      duration_minutes: 130,
      maintenance_price_cents: 8500, // R$ 85.00
      maintenance_duration_minutes: 90,
      maintenance_interval_days: 21,
      cost_price_cents: 2200,
      min_deposit_cents: 3500,
      category_id: catLash.id,
      display_order: 3,
    },
    {
      name: 'Volume Rubi',
      description: 'Volume marcante e denso com fios ultrafinos de toque aveludado e preto profundo.',
      price_cents: 14500, // R$ 145.00
      duration_minutes: 140,
      maintenance_price_cents: 9000, // R$ 90.00
      maintenance_duration_minutes: 100,
      maintenance_interval_days: 21,
      cost_price_cents: 2500,
      min_deposit_cents: 4000,
      category_id: catLash.id,
      display_order: 4,
    },
    {
      name: 'Volume Pérola VIP',
      description: 'Design de alta densidade, sofisticação máxima e glamour supremo para eventos e ocasiões especiais.',
      price_cents: 15000, // R$ 150.00
      duration_minutes: 150,
      maintenance_price_cents: 9500, // R$ 95.00
      maintenance_duration_minutes: 100,
      maintenance_interval_days: 21,
      cost_price_cents: 2800,
      min_deposit_cents: 5000,
      category_id: catLash.id,
      display_order: 5,
    },
  ];

  for (const s of officialServices) {
    await prisma.service.create({
      data: {
        organization_id: org.id,
        category_id: s.category_id,
        name: s.name,
        description: s.description,
        price_cents: s.price_cents,
        duration_minutes: s.duration_minutes,
        maintenance_price_cents: s.maintenance_price_cents,
        maintenance_duration_minutes: s.maintenance_duration_minutes,
        maintenance_interval_days: s.maintenance_interval_days,
        cost_price_cents: s.cost_price_cents,
        min_deposit_cents: s.min_deposit_cents,
        display_order: s.display_order,
      },
    });
  }

  // 5. Payment Methods
  const paymentMethods = [
    { name: 'Pix', code: 'pix', fee_percentage: 0.0 },
    { name: 'Cartão de Crédito', code: 'credit_card', fee_percentage: 3.49 },
    { name: 'Cartão de Débito', code: 'debit_card', fee_percentage: 1.99 },
    { name: 'Dinheiro em Espécie', code: 'cash', fee_percentage: 0.0 },
  ];

  for (const pm of paymentMethods) {
    await prisma.paymentMethod.create({
      data: {
        organization_id: org.id,
        name: pm.name,
        code: pm.code,
        fee_percentage: pm.fee_percentage,
      },
    });
  }

  // 6. Expense Categories
  const expenseCategories = [
    { name: 'Aluguel do Espaço', cost_type: 'FIXED' as const },
    { name: 'Água, Luz e Internet', cost_type: 'FIXED' as const },
    { name: 'Fios e Cola de Extensão', cost_type: 'VARIABLE' as const },
    { name: 'Descartáveis e Higienização', cost_type: 'VARIABLE' as const },
    { name: 'Marketing & Tráfego Pago', cost_type: 'VARIABLE' as const },
    { name: 'Equipamentos e Manutenção', cost_type: 'VARIABLE' as const },
    { name: 'Impostos e Taxas', cost_type: 'FIXED' as const },
  ];

  for (const ec of expenseCategories) {
    await prisma.expenseCategory.create({
      data: {
        organization_id: org.id,
        name: ec.name,
        cost_type: ec.cost_type,
      },
    });
  }

  // 7. Initial Inventory Items
  const inventoryItems = [
    { name: 'Fios Nagaraku 0.07 D (Mix 7-14mm)', sku: 'NAG-007D-MIX', category: 'LASHES' as const, quantity: 15, unit: 'box', min_quantity: 3, cost_price_cents: 3500 },
    { name: 'Cola Sobelle Master Elite 3ml', sku: 'GLUE-SOB-3ML', category: 'GLUE' as const, quantity: 4, unit: 'un', min_quantity: 1, cost_price_cents: 11000 },
    { name: 'Hydrogel Eye Pads (Par)', sku: 'PAD-HYD-01', category: 'PADS' as const, quantity: 100, unit: 'un', min_quantity: 20, cost_price_cents: 150 },
    { name: 'Microbrush Descartável (100un)', sku: 'MBR-100', category: 'DISPOSABLES' as const, quantity: 6, unit: 'pack', min_quantity: 2, cost_price_cents: 1800 },
    { name: 'Escovinhas de Cílios Rosa Glitter (50un)', sku: 'BRS-GLIT-50', category: 'DISPOSABLES' as const, quantity: 8, unit: 'pack', min_quantity: 2, cost_price_cents: 1600 },
  ];

  for (const item of inventoryItems) {
    await prisma.inventoryItem.create({
      data: {
        organization_id: org.id,
        name: item.name,
        sku: item.sku,
        category: item.category,
        quantity: item.quantity,
        unit: item.unit,
        min_quantity: item.min_quantity,
        cost_price_cents: item.cost_price_cents,
      },
    });
  }

  // 8. Default WhatsApp Automation Templates
  const automations = [
    {
      template_type: 'CONFIRMATION_REQUEST' as const,
      timing_hours: 24,
      message_template: 'Olá {cliente}! ✨ Seu agendamento para {servico} no Camila Rodrigues Beauty Studio está marcado para {data} às {horario}. Por favor, confirme respondendo SIM.',
    },
    {
      template_type: 'REMINDER_2H' as const,
      timing_hours: 2,
      message_template: 'Lembrete especial! ✨ Seu horário com a Camila Rodrigues é hoje às {horario}. Estamos te aguardando na Rua Cristiano Angeli, 1514 A. Até breve!',
    },
    {
      template_type: 'POST_SERVICE_CARE' as const,
      timing_hours: 4,
      message_template: 'Foi maravilhoso te atender hoje, {cliente}! 💖 Lembre-se: não molhe os cílios nas primeiras 48h e higienize diariamente com shampoo neutro. Dúvidas estamos aqui!',
    },
    {
      template_type: 'MAINTENANCE_DUE' as const,
      timing_hours: 504, // 21 days
      message_template: 'Olá {cliente}! ✨ Já faz quase 3 semanas da sua extensão {servico}. Que tal garantir o horário da sua manutenção para manter seu olhar impecável? Agende pelo link: {link_agenda}',
    },
  ];

  for (const auto of automations) {
    await prisma.whatsappAutomation.create({
      data: {
        organization_id: org.id,
        template_type: auto.template_type,
        timing_hours: auto.timing_hours,
        message_template: auto.message_template,
      },
    });
  }

  console.log('✅ Seed completed successfully! Organization ID:', org.id, 'Admin:', admin.email);
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
