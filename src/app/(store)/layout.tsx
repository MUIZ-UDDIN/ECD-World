import { AnnouncementBar } from "@/components/announcement-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getCategories, getSettings, getStoreProducts } from "@/lib/catalog-db";
import { site } from "@/lib/site";
import { serializeJsonLd } from "@/lib/utils";

// Render on demand: the build machine should never need the database.
export const dynamic = "force-dynamic";

const organisationSchema = {
  "@context": "https://schema.org",
  "@type": "Store",
  name: site.name,
  description: site.description,
  url: "https://ecdworld.com",
  address: {
    "@type": "PostalAddress",
    addressLocality: site.address.line1,
    addressRegion: "Punjab",
    addressCountry: "PK",
  },
  sameAs: site.socials.map((social) => social.href),
};

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [categories, products, settings] = await Promise.all([
    getCategories(),
    getStoreProducts(),
    getSettings(),
  ]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-200 focus:rounded-full focus:bg-forest focus:px-5 focus:py-2.5 focus:text-sm focus:text-cream"
      >
        Skip to content
      </a>
      <AnnouncementBar announcement={settings.announcement} />
      <SiteHeader
        categories={categories}
        products={products}
        whatsapp={settings.whatsappNumber}
      />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter categories={categories} settings={settings} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(organisationSchema) }}
      />
    </div>
  );
}
