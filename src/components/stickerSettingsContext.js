import {createContext,useContext} from 'react';
export const StickerSettingsContext=createContext(null);
export const useStickerSettings=()=>useContext(StickerSettingsContext);
