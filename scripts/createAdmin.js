#!/usr/bin/env node
// ========================================================================
// BEAUTY STUDIO OS 2.0 — SECURE CLI ADMIN CREATION SCRIPT
// Usage: npm run admin:create [email] [fullName] [password]
// ========================================================================

import readline from 'readline';
import bcrypt from 'bcryptjs';
import prisma from '../server/lib/prisma.js';

async function prompt(question, hidden = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log('================================================================');
  console.log('👑 BEAUTY STUDIO OS 2.0 — CRIAÇÃO SEGURA DE ADMINISTRADOR (CLI)');
  console.log('================================================================\n');

  const args = process.argv.slice(2);
  let email = args[0] || process.env.ADMIN_EMAIL;
  let fullName = args[1] || process.env.ADMIN_NAME;
  let password = args[2] || process.env.ADMIN_PASSWORD;

  if (!email) {
    email = await prompt('E-mail do Administrador / Owner: ');
  }
  if (!fullName) {
    fullName = await prompt('Nome Completo: ') || 'Camila Rodrigues';
  }
  if (!password) {
    password = await prompt('Senha (mínimo 8 caracteres): ');
  }

  if (!email || !email.includes('@')) {
    console.error('❌ E-mail inválido.');
    process.exit(1);
  }

  if (!password || password.length < 8) {
    console.error('❌ A senha deve ter no mínimo 8 caracteres.');
    process.exit(1);
  }

  try {
    // 1. Garantir que a organização principal exista
    let org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
    if (!org) {
      console.log('🏢 Criando Organização Principal (Camila Rodrigues Beauty Studio)...');
      org = await prisma.organization.create({
        data: {
          name: 'Camila Rodrigues Beauty Studio',
          slug: 'camilalash',
          phone: '(11) 94107-0247',
          whatsapp: '11941070247',
          email: 'contato@camilarodriguesbeauty.com.br',
          website: 'https://camilarodriguesbeauty.netlify.app/',
        },
      });
    }

    // 2. Hash da senha com salt de 12 rounds
    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(password, salt);

    // 3. Upsert do usuário
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        password_hash,
        full_name: fullName,
        role: 'OWNER',
        is_active: true,
      },
      create: {
        organization_id: org.id,
        email,
        full_name: fullName,
        password_hash,
        role: 'OWNER',
        is_active: true,
      },
    });

    console.log('\n✅ Administrador configurado com sucesso!');
    console.log(`   ID: ${user.id}`);
    console.log(`   Nome: ${user.full_name}`);
    console.log(`   E-mail: ${user.email}`);
    console.log(`   Perfil: ${user.role}`);
    console.log(`   Organização: ${org.name} (${org.id})\n`);
  } catch (error) {
    console.error('❌ Erro ao criar administrador:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
