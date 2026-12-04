import { AdminPageHeader, Card } from "@/components/admin/ui";
import { PasswordForm, SettingsForm } from "@/components/admin/settings-forms";
import { prisma } from "@/lib/db";

export default async function AdminSettingsPage() {
  const rows = await prisma.setting.findMany();
  const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));

  return (
    <>
      <AdminPageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Contact details and storefront copy. Changes apply immediately."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-[0.68rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Storefront
          </h2>
          <SettingsForm settings={settings} />
        </div>

        <div>
          <h2 className="mb-2 text-[0.68rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Admin account
          </h2>
          <PasswordForm />

          <Card className="mt-4 p-5">
            <h3 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Before launch
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-[0.76rem] leading-relaxed text-muted">
              <li>• Change the seeded admin password.</li>
              <li>• Set a real WhatsApp number and email.</li>
              <li>• Move uploaded images to object storage (S3 / R2 / Vercel Blob).</li>
              <li>• Point DATABASE_URL at Postgres and re-run the schema.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
