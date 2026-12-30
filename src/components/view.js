import { useSyncExternalStore } from "react";

export const VIEW = [0, 0, 1600, 900];
export const VIEW_NARROW = [760, 150, 700, 750];

const query = window.matchMedia("(max-width: 760px)");
const subscribe = (fn) => {
    query.addEventListener("change", fn);
    return () => query.removeEventListener("change", fn);
};

export const useNarrow = () => useSyncExternalStore(subscribe, () => query.matches);
