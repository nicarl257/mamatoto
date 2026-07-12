import { NavLink, Outlet } from "react-router-dom";
import "./StaffLayout.css";

export default function StaffLayout() {
  return (
    <div className="staff-layout">
      <div className="staff-tabs">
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
      <Outlet />
    </div>
  );
}
