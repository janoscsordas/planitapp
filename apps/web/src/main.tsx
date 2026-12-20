import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { ErrorPage } from "@/components/error-page";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // The signed-in pages scroll inside this element instead of the window (see routes/$orgSlug.tsx).
  scrollToTopSelectors: ["#app-scroll"],
  defaultErrorComponent: ErrorPage,
});

// After a deploy, tabs that were already open ask for page chunks that are no longer there. Reloading gets the new
// version; once per minute at most, so a chunk that's really broken shows the error page instead of reloading forever.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("planit-chunk-reload") ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem("planit-chunk-reload", String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
      <Toaster position="top-center" />
    </ThemeProvider>
  </StrictMode>,
);
