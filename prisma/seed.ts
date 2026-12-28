import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required to seed the database');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const resources = [
  {
    slug: 'quick-start-guide',
    category: 'guides' as const,
    title: 'دليل البدء السريع',
    description: 'خطوات قصيرة لتشغيل المشروع وفهم بنيته الأساسية.',
  },
  {
    slug: 'rtl-interface-notes',
    category: 'frontend' as const,
    title: 'ملاحظات واجهات RTL',
    description: 'قواعد عملية لبناء واجهة عربية واضحة وسهلة القراءة.',
  },
  {
    slug: 'safe-api-basics',
    category: 'backend' as const,
    title: 'أساسيات واجهة API الآمنة',
    description: 'نصائح مختصرة لقراءة البيانات دون كشف تفاصيل حساسة.',
  },
];

async function main() {
  for (const resource of resources) {
    await prisma.resource.upsert({
      where: { slug: resource.slug },
      create: resource,
      update: {
        title: resource.title,
        description: resource.description,
      },
    });
  }

  console.log(`Seeded ${resources.length} resources.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
