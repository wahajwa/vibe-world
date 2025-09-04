import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { toast } from "sonner";
import type { GAStatusResponse } from "@shared/api";

interface ConnectionStatusProps {
  status: GAStatusResponse;
  onDisconnected: () => void;
}

export function ConnectionStatus({ status, onDisconnected }: ConnectionStatusProps) {
  const handleDisconnect = async () => {
    try {
      const res = await fetch("/api/ga/disconnect", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      toast.success("Disconnected from GA4");
      onDisconnected();
    } catch (e: any) {
      toast.error(e.message || "Failed to disconnect");
    }
  };

  const getAuthTypeLabel = (authType: string | null) => {
    switch (authType) {
      case 'oauth':
        return 'Google OAuth';
      case 'service_account':
        return 'Service Account';
      default:
        return 'Unknown';
    }
  };

  const getAuthTypeColor = (authType: string | null) => {
    switch (authType) {
      case 'oauth':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'service_account':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              Connected to GA4
            </CardTitle>
            <CardDescription>
              Property ID: {status.propertyId}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge 
              variant="outline" 
              className={getAuthTypeColor(status.authType)}
            >
              {getAuthTypeLabel(status.authType)}
            </Badge>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleDisconnect}
            >
              Disconnect
            </Button>
          </div>
        </div>
      </CardHeader>
    </Card>
  );
}
