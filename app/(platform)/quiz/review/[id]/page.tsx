import { ResultPage } from "@/components/results/report";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ResultPage id={(await params).id}/>;
}
