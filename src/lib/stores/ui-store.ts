"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UiStoreState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean) => void;
  selectedDeliverableIds: string[];
  toggleDeliverableSelection: (id: string) => void;
  clearDeliverableSelection: () => void;
}

export const useUiStore = create<UiStoreState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      selectedDeliverableIds: [],
      toggleDeliverableSelection: (id) =>
        set((state) => ({
          selectedDeliverableIds: state.selectedDeliverableIds.includes(id)
            ? state.selectedDeliverableIds.filter((x) => x !== id)
            : [...state.selectedDeliverableIds, id],
        })),
      clearDeliverableSelection: () => set({ selectedDeliverableIds: [] }),
    }),
    {
      name: "br-ui-store",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    },
  ),
);
