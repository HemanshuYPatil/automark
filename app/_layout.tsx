import { Stack } from "expo-router";
import * as Sentry from "@sentry/react-native";
import React from "react";
import { Slot } from "expo-router";
import { AuthProvider } from "../hooks/useAuth";

Sentry.init({
  dsn: "https://b6f15045d3986781f22cd6e98cd683d5@o4509830966935552.ingest.us.sentry.io/4509830969163776",
  tracesSampleRate: 1.0, // Adjust as needed
  environment: "production",
  attachScreenshot: true,
  debug: true, // Helpful for local troubleshooting
});

function Layout() {
  return (
    <AuthProvider>
      <Slot />
    </AuthProvider>
  );
}

export default Sentry.wrap(Layout);
