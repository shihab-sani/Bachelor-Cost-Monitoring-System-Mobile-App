export const taka = (n: number) =>
    `৳${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const takaShort = (n: number) =>
    `৳${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export const monthName = (y: number, m: number) =>
    new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });

export const relative = (iso: string) => {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
};

export const initials = (name: string) =>
    name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
