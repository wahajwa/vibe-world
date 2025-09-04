import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import type { GAConnectRequest, GAStatusResponse } from "@shared/api";

export default function ConnectGaForm({ onConnected }: { onConnected: () => void }) {
  const [propertyId, setPropertyId] = useState("");
  const [json, setJson] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      const encoded = typeof window !== "undefined" ? btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, "utf-8").toString("base64");
      const body: GAConnectRequest = { propertyId, serviceAccountJson: `base64:${encoded}` };
      let res: Response | null = null;
      try {
        res = await fetch("/api/ga/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(body),
        });
      } catch {
        const textBody = `propertyId=${propertyId}\nserviceAccount=base64:${encoded}`;
        res = await fetch("/api/ga/connect", {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          credentials: "same-origin",
          body: textBody,
        });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      const status = await fetch("/api/ga/status", { credentials: "same-origin" });
      const data = (await status.json()) as GAStatusResponse;
      if (data.connected) {
        toast.success("Connected to GA4");
        onConnected();
      } else {
        // In some browsers cookies are blocked until user interaction or cross-site rules apply; still inform user
        toast.success("Connection request sent. If metrics don’t load, enable third-party cookies and retry.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to connect");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card id="connect">
      <CardHeader>
        <CardTitle>Connect your Google Analytics 4</CardTitle>
        <CardDescription>
          Paste a GA4 Property ID and a Service Account JSON that has at least read access to that property. Your
          credentials are used only to fetch reports and are not stored persistently.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <label className="text-sm font-medium">GA4 Property ID</label>
          <Input placeholder="123456789" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-sm font-medium">Service Account JSON</label>
          <Textarea
            placeholder='{"type":"service_account","project_id":"...","private_key_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\\n...","client_email":"..."}'
            rows={8}
            value={json}
            onChange={(e) => setJson(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Ensure the service account email has Viewer access to your GA4 property. You can remove access at any time.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" onClick={submit} disabled={!propertyId || !json || loading}>
            {loading ? "Connecting..." : "Connect"}
          </Button>
          <a
            href="https://support.google.com/analytics/answer/1009702?hl=en"
            target="_blank"
            rel="noreferrer"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            How to find my Property ID
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
