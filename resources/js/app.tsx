import "../css/app.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { createInertiaApp } from "@inertiajs/react";

const pages = import.meta.glob("./pages/*.tsx", { eager: true }) as Record<
    string,
    { default: React.ComponentType }
>;
createInertiaApp({
    title: (title) => `${title} · Jurnal Santri`,
    resolve: (name) => pages[`./pages/${name}.tsx`].default,
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
    progress: { color: "#13834d" },
});
