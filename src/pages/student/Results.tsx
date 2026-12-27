import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import ReportCardView from "../../components/ReportCardView";
import { must, secLabel, useList } from "../../components/kit";

export default function StudentResults() {
  const { profile } = useAuth();
  const enr = useList(() => must(supabase.from("enrollments").select("sections(grade,name,stream,academic_years(name,is_active))")));
  const sec = (enr.rows.find((e: any) => e.sections?.academic_years?.is_active) ?? enr.rows[0])?.sections;
  return <ReportCardView name={profile!.full_name} section={sec ? secLabel(sec) : ""} />;
}
