import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, BarChart3, Box, FileText, HeartPulse, LayoutDashboard, Pill, Settings, User } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { LogoMark } from "@/components/Logo";

export const NAV = [
  { title: "Overview", url: "/dashboard", icon: LayoutDashboard },
  { title: "Digital Twin", url: "/digital-twin", icon: HeartPulse },
  { title: "ECG Analysis", url: "/ecg", icon: Activity },
  { title: "Heart Structure (MRI)", url: "/mri", icon: Box },
  { title: "Clinical Insights", url: "/insights", icon: BarChart3 },
  { title: "Medication Safety", url: "/medication-safety", icon: Pill },
  { title: "Reports", url: "/reports", icon: FileText },
] as const;
const ACCOUNT = [
  { title: "Profile", url: "/profile", icon: User },
  { title: "Settings", url: "/settings", icon: Settings },
] as const;

export function AppSidebar() {
  const { state } = useSidebar();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const group = (label: string, items: ReadonlyArray<{ title: string; url: string; icon: typeof User }>) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((i) => (
            <SidebarMenuItem key={i.url}>
              <SidebarMenuButton asChild isActive={path === i.url} tooltip={i.title} className="h-10 data-[active=true]:bg-primary/20 data-[active=true]:text-accent">
                <Link to={i.url}>
                  <i.icon />
                  <span>{i.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/dashboard" className="flex items-center gap-2 px-1 py-2">
          <LogoMark className="h-8 w-8 shrink-0" />
          {state === "expanded" && <span className="font-display text-lg font-bold">Cardio<span className="text-gradient">Twin</span></span>}
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {group("Platform", NAV)}
        {group("Account", ACCOUNT)}
      </SidebarContent>
    </Sidebar>
  );
}
