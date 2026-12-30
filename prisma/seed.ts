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
  // Seeding supplies missing examples, not an editor or a reset. In particular,
  // an edited, archived or user-created resource with a sample slug is owned by
  // the application, so a rerun must leave every existing field untouched.
  const { count } = await prisma.resource.createMany({
    data: resources,
    skipDuplicates: true,
  });
  console.log(`Added ${count} missing example resources.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
