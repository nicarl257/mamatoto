import { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { getCHWs, getLatestReadingsBatch, getMissedVisitAlerts, getMothers } from "../services/api";
import DashboardOverview from "./DashboardOverview";
import DashboardAskAI from "./DashboardAskAI";

const CHW_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
);

export default function DashboardHome() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [mothers, setMothers]           = useState([]);
  const [readings, setReadings]         = useState({});
  const [chwCount, setChwCount]         = useState(0);
  const [missedVisits, setMissedVisits] = useState([]);
  const [loading, setLoading]           = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [mothersRes, chwRes, missedRes] = await Promise.all([getMothers(), getCHWs(), getMissedVisitAlerts()]);
        const allMothers = mothersRes.data || [];
        if (!mounted) return;
        setMothers(allMothers);
        setChwCount(chwRes.data?.length || 0);
        setMissedVisits(missedRes.data || []);
        const ids = allMothers.map((m) => m._id || m.id);
        const readingsRes = await getLatestReadingsBatch(ids);
        if (mounted) setReadings(readingsRes.data || {});
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const firstName = user?.name?.split(" ")[0] || "there";

  return (
    <>
      <DashboardOverview
        mothers={mothers}
        readings={readings}
        loading={loading}
        title="Dashboard"
        subtitle={`Welcome back, ${firstName}. Here is today's maternal monitoring summary.`}
        extraCard={{ label: "CHWs Registered", value: chwCount, sub: "community health workers", accent: "navy", icon: CHW_ICON }}
        missedVisitsCount={missedVisits.length}
        onOpenMothers={() => navigate("/dashboard/patients")}
        onOpenMother={(id) => navigate("/dashboard/patients/" + id)}
        onMissedVisitsClick={() => navigate("/dashboard/patients")}
      />
      <DashboardAskAI />
    </>
  );
}
