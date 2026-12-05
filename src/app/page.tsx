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
      <header className="mb-7">
        <p className="mb-2.5 text-[0.85rem] font-bold text-[#47745a]">مكتبة موارد عربية صغيرة</p>
        <h1 className="m-0 max-w-[560px] text-[clamp(2rem,7vw,3.8rem)] leading-[1.12] tracking-[-0.04em] text-[#17231b]">
          اعثر على ما تحتاجه، بلا ضجيج.
        </h1>
        <p className="mt-4 mb-0 max-w-[600px] text-[1.05rem] leading-[1.8] text-[#5e6c63]">
          موارد مختصرة قابلة للنسخ والاستخدام. اختر من القائمة ما يناسب مشروعك.
        </p>
      </header>

      {unavailable ? (
        <p
          className="rounded-2xl border border-dashed border-[#b9cabe] bg-[#fbfdfb] p-5 leading-[1.8] text-[#536359]"
          role="status"
        >
          الموارد غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.
        </p>
      ) : resources.length === 0 ? (
        <p
          className="rounded-2xl border border-dashed border-[#b9cabe] bg-[#fbfdfb] p-5 leading-[1.8] text-[#536359]"
          role="status"
        >
          لا توجد موارد بعد. أضف بيانات المثال لعرض أول مجموعة.
        </p>
      ) : (
        <section className="grid gap-3" aria-label="قائمة الموارد">
          {resources.map((resource) => (
            <article
              className="rounded-2xl border border-[#dce5dd] bg-white p-5 shadow-[0_8px_24px_rgb(44_75_53/5%)]"
              key={resource.slug}
            >
              <h2 className="m-0 text-[1.15rem] text-[#213629]">{resource.title}</h2>
              <p className="mt-2 mb-0 leading-[1.7] text-[#5e6c63]">{resource.description}</p>
              <code className="mt-3.5 inline-block cursor-copy rounded-md bg-[#edf5ee] px-2 py-1 font-mono text-[0.78rem] text-[#47745a] select-all [direction:ltr]">
                {resource.slug}
              </code>
            </article>
          ))}
        </section>
      )}
      <footer className="mt-7 border-t border-[#dce5dd] pt-2.5">
        <Link
          className="inline-flex min-h-11 items-center text-[#285640] underline-offset-4"
          href="/admin"
          prefetch={false}
        >
          دخول إدارة المنتجات
        </Link>
      </footer>
    </main>
  );
}
