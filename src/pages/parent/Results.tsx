import { Link } from "react-router-dom";
import ReportCardView from "../../components/ReportCardView";
import { useChildren } from "../../lib/children";
import { Sel } from "../../components/kit";

export default function ParentResults() {
  const { children, loading, child, pick } = useChildren();
  if (!loading && !child) return <div className="t ap-panel"><p className="ap-empty">No children are linked to your account yet. Please contact the school office.</p><Link className="btn btn-w kt-mini" to="/app/parent">Back</Link></div>;
  return (<>
    {children.length > 1 && <div className="kt-bar noprint"><Sel label="Child" value={child?.student_id ?? ""} onChange={pick} options={children.map((c) => ({ v: c.student_id, l: c.full_name }))} /></div>}
    {child && <ReportCardView key={child.student_id} studentId={child.student_id} name={child.full_name} section={child.section ?? ""} />}
  </>);
}
