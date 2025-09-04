import { useState } from "react";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { toast } from "sonner";
import type { OAuthInitiateResponse } from "@shared/api";

interface ConnectGaOAuthProps {
  onConnected: () => void;
}

export function ConnectGaOAuth({ onConnected }: ConnectGaOAuthProps) {
  const [propertyId, setPropertyId] = useState("");
  const [loading, setLoading] = useState(false);

  const handleOAuthConnect = async () => {
    if (!propertyId.trim()) {
      toast.error("Please enter a GA4 Property ID");
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({ propertyId: propertyId.trim() });
      const res = await fetch(`/api/auth/google?${params.toString()}`, {
        credentials: "same-origin",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      const data = (await res.json()) as OAuthInitiateResponse;
      
      // Open OAuth flow in the same window
      window.location.href = data.authUrl;
    } catch (e: any) {
      toast.error(e.message || "Failed to initiate OAuth");
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Connect with Google OAuth
        </CardTitle>
        <CardDescription>
          Sign in with your Google account that has access to your GA4 property. This is easier than using service account credentials.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <label className="text-sm font-medium">GA4 Property ID</label>
          <Input 
            placeholder="123456789" 
            value={propertyId} 
            onChange={(e) => setPropertyId(e.target.value)}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            Your Google account must have Viewer access to this GA4 property.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            type="button" 
            onClick={handleOAuthConnect} 
            disabled={!propertyId.trim() || loading}
            className="flex items-center gap-2"
          >
            {loading ? (
              "Redirecting..."
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Sign in with Google
              </>
            )}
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
