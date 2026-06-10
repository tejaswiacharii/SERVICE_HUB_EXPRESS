import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { Plus, Wrench, LogOut, MoreVertical, MapPin, Calendar, Search, Trash2, ImageIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — ServiceHub" }] }),
  component: Dashboard,
});

const CATEGORIES = ["cleaning", "plumbing", "electrical", "gardening", "appliance_repair", "painting", "other"] as const;
const STATUSES = ["pending", "in_progress", "completed", "cancelled"] as const;
type Category = (typeof CATEGORIES)[number];
type Status = (typeof STATUSES)[number];

type ServiceRequest = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: Category;
  address: string;
  preferred_time: string;
  status: Status;
  image_path: string | null;
  created_at: string;
  updated_at: string;
};

const reqSchema = z.object({
  title: z.string().trim().min(2, "Title is too short").max(120),
  description: z.string().trim().min(5, "Add a brief description").max(2000),
  category: z.enum(CATEGORIES),
  address: z.string().trim().min(3, "Address is required").max(300),
  preferred_time: z.string().min(1, "Pick a preferred time"),
});

const STATUS_LABEL: Record<Status, string> = {
  pending: "Pending",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};
const CATEGORY_LABEL: Record<Category, string> = {
  cleaning: "Cleaning",
  plumbing: "Plumbing",
  electrical: "Electrical",
  gardening: "Gardening",
  appliance_repair: "Appliance repair",
  painting: "Painting",
  other: "Other",
};
const STATUS_STYLE: Record<Status, string> = {
  pending: "bg-secondary text-secondary-foreground",
  in_progress: "bg-accent/30 text-accent-foreground",
  completed: "bg-primary/15 text-primary",
  cancelled: "bg-destructive/15 text-destructive",
};

function Dashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState<string>("");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["service_requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ServiceRequest[];
    },
  });

  const createMut = useMutation({
    mutationFn: async (vars: { values: z.infer<typeof reqSchema>; file: File | null }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");

      let image_path: string | null = null;
      if (vars.file) {
        const path = `${u.user.id}/${crypto.randomUUID()}-${vars.file.name}`;
        const { error } = await supabase.storage.from("service-request-images").upload(path, vars.file);
        if (error) throw error;
        image_path = path;
      }

      const { error } = await supabase.from("service_requests").insert({
        user_id: u.user.id,
        ...vars.values,
        preferred_time: new Date(vars.values.preferred_time).toISOString(),
        image_path,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Request created");
      qc.invalidateQueries({ queryKey: ["service_requests"] });
      setOpen(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to create"),
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const { error } = await supabase.from("service_requests").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status updated");
      qc.invalidateQueries({ queryKey: ["service_requests"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const deleteMut = useMutation({
    mutationFn: async (req: ServiceRequest) => {
      if (req.image_path) {
        await supabase.storage.from("service-request-images").remove([req.image_path]);
      }
      const { error } = await supabase.from("service_requests").delete().eq("id", req.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Request deleted");
      qc.invalidateQueries({ queryKey: ["service_requests"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.address.toLowerCase().includes(q);
    });
  }, [requests, search, statusFilter]);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Wrench className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold">ServiceHub</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">{email}</span>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Your service requests</h1>
            <p className="mt-1 text-sm text-muted-foreground">{requests.length} total · {requests.filter(r => r.status === "pending").length} pending</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="lg"><Plus className="mr-2 h-4 w-4" /> New request</Button>
            </DialogTrigger>
            <NewRequestDialog onSubmit={(v, f) => createMut.mutate({ values: v, file: f })} loading={createMut.isPending} />
          </Dialog>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, address…" className="pl-9" />
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as Status | "all")}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {isLoading ? (
            <p className="col-span-full text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed bg-card p-12 text-center">
              <p className="text-base font-medium">No requests yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Create your first service request to get started.</p>
            </div>
          ) : (
            filtered.map((r) => (
              <RequestCard
                key={r.id}
                req={r}
                onStatusChange={(s) => statusMut.mutate({ id: r.id, status: s })}
                onDelete={() => deleteMut.mutate(r)}
              />
            ))
          )}
        </div>
      </main>
    </div>
  );
}

function RequestCard({ req, onStatusChange, onDelete }: { req: ServiceRequest; onStatusChange: (s: Status) => void; onDelete: () => void }) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (req.image_path) {
      supabase.storage.from("service-request-images").createSignedUrl(req.image_path, 3600).then(({ data }) => {
        if (active && data) setImgUrl(data.signedUrl);
      });
    }
    return () => { active = false; };
  }, [req.image_path]);

  return (
    <article className="overflow-hidden rounded-2xl border bg-card">
      {imgUrl && (
        <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
          <img src={imgUrl} alt={req.title} className="h-full w-full object-cover" />
        </div>
      )}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={STATUS_STYLE[req.status]} variant="secondary">{STATUS_LABEL[req.status]}</Badge>
              <Badge variant="outline">{CATEGORY_LABEL[req.category]}</Badge>
            </div>
            <h3 className="mt-2 truncate text-lg font-semibold">{req.title}</h3>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {STATUSES.filter((s) => s !== req.status).map((s) => (
                <DropdownMenuItem key={s} onClick={() => onStatusChange(s)}>
                  Mark as {STATUS_LABEL[s]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
                <Trash2 className="mr-2 h-4 w-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{req.description}</p>
        <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
          <div className="flex items-center gap-2"><MapPin className="h-4 w-4" /> {req.address}</div>
          <div className="flex items-center gap-2"><Calendar className="h-4 w-4" /> {new Date(req.preferred_time).toLocaleString()}</div>
        </div>
      </div>
    </article>
  );
}

function NewRequestDialog({ onSubmit, loading }: { onSubmit: (v: z.infer<typeof reqSchema>, file: File | null) => void; loading: boolean }) {
  const [category, setCategory] = useState<Category>("cleaning");
  const [file, setFile] = useState<File | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = reqSchema.safeParse({
      title: fd.get("title"),
      description: fd.get("description"),
      category,
      address: fd.get("address"),
      preferred_time: fd.get("preferred_time"),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    onSubmit(parsed.data, file);
  }

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>New service request</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" placeholder="e.g. Kitchen sink leak" required maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" placeholder="Describe the issue or service needed" required maxLength={2000} rows={3} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="preferred_time">Preferred time</Label>
            <Input id="preferred_time" name="preferred_time" type="datetime-local" required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="address">Address</Label>
          <Input id="address" name="address" placeholder="Street, city" required maxLength={300} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="image" className="flex items-center gap-2"><ImageIcon className="h-4 w-4" /> Reference image (optional)</Label>
          <Input id="image" name="image" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={loading}>{loading ? "Creating…" : "Create request"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
