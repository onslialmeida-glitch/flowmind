import { Outlet, createRootRoute, HeadContent, Scripts, Link } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="text-center">
        <p className="text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl text-display">Sem rota para isso.</h1>
        <Link to="/" className="mt-6 inline-block underline text-foreground">Voltar ao agora</Link>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#f8f6f1" },
      { title: "FlowMind — Faça isso agora" },
      { name: "description", content: "Sistema pessoal de execução. Decida em segundos. Aja agora." },
      { property: "og:title", content: "FlowMind — Faça isso agora" },
      { property: "og:description", content: "Sistema pessoal de execução. Decida em segundos. Aja agora." },
      { property: "og:type", content: "website" },
      { name: "twitter:title", content: "FlowMind — Faça isso agora" },
      { name: "twitter:description", content: "Sistema pessoal de execução. Decida em segundos. Aja agora." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/a69d581b-1044-405b-b140-1fb0d2ce7b65/id-preview-8bd22c3f--ccf05cef-abcd-4ad5-b07d-90d2dbf7ce7a.lovable.app-1777640773495.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/a69d581b-1044-405b-b140-1fb0d2ce7b65/id-preview-8bd22c3f--ccf05cef-abcd-4ad5-b07d-90d2dbf7ce7a.lovable.app-1777640773495.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootShell,
  component: () => <Outlet />,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
