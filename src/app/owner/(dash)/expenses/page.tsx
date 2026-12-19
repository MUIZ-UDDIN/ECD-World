import { redirect } from "next/navigation";

export default function OwnerExpensesRedirect() {
  redirect("/owner#expenses");
}
