import Link from 'next/link';
import {
  listResources,
  ResourceStoreUnavailableError,
  type ResourceSummary,
} from '../lib/resources';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let resources: ResourceSummary[] = [];
  let unavailable = false;

  try {
    resources = await listResources();
  } catch (error) {
    if (error instanceof ResourceStoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  return (
    <main>
      <header className="hero">
        <p className="eyebrow">مكتبة موارد عربية صغيرة</p>
        <h1>اعثر على ما تحتاجه، بلا ضجيج.</h1>
        <p className="lede">
          موارد مختصرة قابلة للنسخ والاستخدام. اختر من القائمة ما يناسب مشروعك.
        </p>
      </header>

      {unavailable ? (
        <p className="notice" role="status">
          الموارد غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.
        </p>
      ) : resources.length === 0 ? (
        <p className="notice" role="status">
          لا توجد موارد بعد. أضف بيانات المثال لعرض أول مجموعة.
        </p>
      ) : (
        <section className="resource-list" aria-label="قائمة الموارد">
          {resources.map((resource) => (
            <article className="resource-card" key={resource.slug}>
              <h2>{resource.title}</h2>
              <p>{resource.description}</p>
              <code className="resource-slug">{resource.slug}</code>
            </article>
          ))}
        </section>
      )}
      <footer className="admin-entry">
        <Link href="/admin" prefetch={false}>
          دخول إدارة المنتجات
        </Link>
      </footer>
    </main>
  );
}
