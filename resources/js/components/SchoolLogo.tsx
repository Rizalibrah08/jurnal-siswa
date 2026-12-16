import { usePage } from "@inertiajs/react";
import type { Shared } from "../types";

export default function SchoolLogo({
    light = false,
    className = "",
}: {
    light?: boolean;
    className?: string;
}) {
    const { school } = usePage<Shared>().props;
    return (
        <span className={`brand-mark ${light ? "light" : ""} ${className}`}>
            {school.logo_url ? (
                <img
                    src={school.logo_url}
                    alt="Logo sekolah"
                    className="h-full w-full object-contain rounded-[inherit] bg-white p-0.5"
                />
            ) : (
                "JS"
            )}
        </span>
    );
}
