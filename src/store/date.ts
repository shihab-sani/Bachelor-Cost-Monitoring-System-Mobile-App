import { create } from 'zustand';
import { format } from 'date-fns';

interface DateState {
    selectedDate: string; // YYYY-MM-DD
    selectedMonthId: string | null;
    setSelectedDate: (date: string, monthId: string) => void;
    setInitialMonth: (monthId: string) => void;
    resetToToday: () => void;
}

export const useDateStore = create<DateState>((set) => ({
    selectedDate: format(new Date(), 'yyyy-MM-dd'),
    selectedMonthId: null,
    setSelectedDate: (date, monthId) => set({ selectedDate: date, selectedMonthId: monthId }),
    setInitialMonth: (monthId) => set({ selectedMonthId: monthId }),
    resetToToday: () => set({ selectedDate: format(new Date(), 'yyyy-MM-dd') }),
}));
