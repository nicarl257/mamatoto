import { NavLink, Outlet, useOutletContext } from "react-router-dom";
import "./StaffLayout.css";

export default function StaffLayout() {
  // AppShell provides { user, apiStatus, socketStatus } to its Outlet —
  // must be re-forwarded here or every Staff sub-tab's useOutletContext()
  // silently gets undefined, breaking any admin/super_admin gating.
  const ctx = useOutletContext();

  return (
    <div className="staff-layout">
      <div className="staff-tabs">
        <NavLink
          to="nurses"
          className={({ isActive }) => "staff-tab" + (isActive ? " is-active" : "")}
        >
          Nurses
        </NavLink>
        <NavLink
          to="community-workers"
          className={({ isActive }) => "staff-tab" + (isActive ? " is-active" : "")}
        >
          Community Workers
        </NavLink>
        <NavLink
          to="clinicians"
          className={({ isActive }) => "staff-tab" + (isActive ? " is-active" : "")}
        >
          Clinicians
        </NavLink>
        <NavLink
          to="lab-scientists"
          className={({ isActive }) => "staff-tab" + (isActive ? " is-active" : "")}
        >
          Lab Scientists
        </NavLink>
      </div>
      <Outlet context={ctx} />
    </div>
  );
}
