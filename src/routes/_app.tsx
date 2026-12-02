import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Bell, Loader2, LogOut, Settings, User } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/AppSidebar";
import { ChatWidget } from "@/components/app/ChatWidget";
import { useAuth } from "@/hooks/use-auth";
import { displayName, ecgQuery, profileQuery } from "@/lib/data";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    if (!loading && !user) nav({ to: "/login" });
  }, [loading, user, nav]);
  const profile = useQuery({ ...profileQuery(user?.id ?? ""), enabled: !!user });
  const ecg = useQuery({ ...ecgQuery(user?.id ?? ""), enabled: !!user });

  if (loading || !user) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-8 w-8 animate-spin text-accent" aria-label="Loading" /></div>;
  }
  const name = displayName(profile.data?.full_name, user.email, user.user_metadata);
  const initials = name.split(/\s+/).map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  const notes = [
    !profile.data && "Complete your profile so reports include your details.",
    (ecg.data?.length ?? 0) === 0 && "Upload your first ECG file to start your assessment history.",
    ecg.data?.some((e) => e.status === "uploaded") && "ECG files are waiting for the processing service to be connected.",
  ].filter((x): x is string => typeof x === "string");

  async function logout() {
    await signOut();
    nav({ to: "/login" });
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-3 sm:px-6">
            <SidebarTrigger aria-label="Toggle sidebar" />
            <span className="hidden rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[11px] text-warning md:inline">Research prototype · not for diagnosis</span>
            <div className="ml-auto flex items-center gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={`Notifications (${notes.length})`} className="relative">
                    <Bell />
                    {notes.length > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent" />}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80">
                  <p className="font-semibold">Notifications</p>
                  {notes.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">You're all caught up.</p> : (
                    <ul className="mt-2 space-y-2 text-sm text-muted-foreground">{notes.map((n) => <li key={n} className="rounded-md bg-secondary p-2">{n}</li>)}</ul>
                  )}
                </PopoverContent>
              </Popover>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-full p-1 pr-3 hover:bg-secondary" aria-label="Account menu">
                    <Avatar className="h-8 w-8"><AvatarFallback className="bg-brand text-xs font-semibold text-primary-foreground">{initials}</AvatarFallback></Avatar>
                    <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{name}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link to="/profile"><User /> Profile</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/settings"><Settings /> Settings</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={logout}><LogOut /> Log out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="flex-1 px-3 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>
      <ChatWidget />
    </SidebarProvider>
  );
}
