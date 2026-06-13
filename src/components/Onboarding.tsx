/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ShieldCheck, Cpu, FolderHeart, Sparkles, Check, Moon, Sun } from "lucide-react";
import { saveSetting } from "../services/db";

interface OnboardingProps {
  onComplete: (theme: "dark" | "light", accent: string) => void;
}

const ACCENT_COLORS = [
  { name: "indigo", label: "Indigo Royal", bg: "bg-indigo-600", border: "border-indigo-400" },
  { name: "emerald", label: "Emerald Life", bg: "bg-emerald-600", border: "border-emerald-400" },
  { name: "violet", label: "Midnight Amethyst", bg: "bg-violet-600", border: "border-violet-400" },
  { name: "amber", label: "Solar Amber", bg: "bg-amber-500", border: "border-amber-400" },
  { name: "rose", label: "Rose Velvet", bg: "bg-rose-600", border: "border-rose-400" },
  { name: "slate", label: "Graphite Slate", bg: "bg-slate-600", border: "border-slate-400" },
];

export default function Onboarding({ onComplete }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [selectedTheme, setSelectedTheme] = useState<"dark" | "light">("dark");
  const [selectedAccent, setSelectedAccent] = useState("indigo");
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const steps = [
    {
      title: "Your Private Media Sanctuary",
      description: "Welcome to a fully local-first personal media workspace. We believe your media belongs to you. Zero tracking, zero logins, and absolutely no external server uploads.",
      icon: <ShieldCheck className="w-16 h-16 text-indigo-400" id="onb-icon-1" />,
    },
    {
      title: "Offline-First Powered",
      description: "Utilising advanced browser IndexedDB storage and client-side processing, your custom collections, playlists, videos, and music remain fully functional here—even while 100% offline.",
      icon: <Cpu className="w-16 h-16 text-emerald-400" id="onb-icon-2" />,
    },
    {
      title: "Customise Your Vibe",
      description: "Tailor the interface to your aesthetic tastes. Pick a mode and signature brand tone.",
      icon: <Sparkles className="w-16 h-16 text-violet-400" id="onb-icon-3" />,
    },
  ];

  const handleNext = async () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      setIsSynthesizing(true);
      try {
        // Save theme preferences and finalize onboarding
        await saveSetting("theme", selectedTheme);
        await saveSetting("accentColor", selectedAccent);
        await saveSetting("onboardingCompleted", true);

        onComplete(selectedTheme, selectedAccent);
      } catch (err) {
        console.error("Failed to save settings:", err);
        // Save fallback settings anyway
        await saveSetting("theme", selectedTheme);
        await saveSetting("accentColor", selectedAccent);
        await saveSetting("onboardingCompleted", true);
        onComplete(selectedTheme, selectedAccent);
      } finally {
        setIsSynthesizing(false);
      }
    }
  };

  const currentAccent = ACCENT_COLORS.find(c => c.name === selectedAccent) || ACCENT_COLORS[0];

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-950 text-slate-100 p-6 selection:bg-indigo-500/30 font-sans" id="onboarding-root">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-slate-900/40 via-slate-950 to-slate-950 -z-10" />

      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/60 p-8 backdrop-blur-xl shadow-2xl" id="onboarding-frame">
        {/* Animated background shape */}
        <div className="absolute -top-12 -left-12 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl -z-10" />
        <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl -z-10" />

        <div className="flex justify-between items-center mb-10" id="onboarding-header">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse" />
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase font-mono">Local-First Space</span>
          </div>
          <span className="text-xs font-mono text-slate-500" id="onb-step-counter">
            {step + 1} of {steps.length}
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            className="flex flex-col items-center text-center min-h-[300px]"
            id={`onb-step-container-${step}`}
          >
            <div className="mb-6 p-4 bg-slate-800/40 rounded-2xl border border-slate-700/50 shadow-inner">
              {steps[step].icon}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white mb-3 leading-tight" id={`onb-step-title-${step}`}>
              {steps[step].title}
            </h1>

            <p className="text-slate-400 text-sm max-w-sm mb-6 leading-relaxed" id={`onb-step-desc-${step}`}>
              {steps[step].description}
            </p>

            {/* Customizer Sub-View in Step 3 */}
            {step === 2 && (
              <div className="w-full space-y-5 animate-fade-in text-left">
                {/* Theme Selector */}
                <div id="onb-theme-selection">
                  <span className="text-xs font-mono font-bold tracking-wider text-slate-500 uppercase block mb-2.5">
                    1. Space Layout Mode
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setSelectedTheme("dark")}
                      className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-sm font-semibold transition-all ${
                        selectedTheme === "dark"
                          ? "bg-slate-800/80 border-slate-600 text-white shadow-md shadow-black/20"
                          : "bg-slate-900/30 border-slate-800/60 text-slate-400 hover:text-slate-200"
                      }`}
                      id="theme-dark-btn"
                    >
                      <Moon className="w-4 h-4 text-indigo-400" />
                      Onyx Dark
                    </button>
                    <button
                      onClick={() => setSelectedTheme("light")}
                      className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-sm font-semibold transition-all ${
                        selectedTheme === "light"
                          ? "bg-slate-100 border-slate-300 text-slate-900 shadow-md shadow-black/5"
                          : "bg-slate-900/30 border-slate-800/60 text-slate-400 hover:text-slate-200"
                      }`}
                      id="theme-light-btn"
                    >
                      <Sun className="w-4 h-4 text-amber-500" />
                      Paper Light
                    </button>
                  </div>
                </div>

                {/* Accent Colors */}
                <div id="onb-accent-selection">
                  <span className="text-xs font-mono font-bold tracking-wider text-slate-500 uppercase block mb-2.5">
                    2. Signature Accent
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {ACCENT_COLORS.map((accent) => (
                      <button
                        key={accent.name}
                        onClick={() => setSelectedAccent(accent.name)}
                        className={`group relative flex items-center gap-1.5 p-2 rounded-xl border text-xs font-medium transition-all ${
                          selectedAccent === accent.name
                            ? `${accent.bg} border-transparent text-white shadow-lg shadow-black/15`
                            : "bg-slate-900/30 border-slate-800/60 text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                        }`}
                        id={`onb-accent-${accent.name}`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${accent.name === selectedAccent ? "bg-white" : accent.bg} shrink-0`} />
                        <span className="truncate">{accent.name.substring(0, 1).toUpperCase() + accent.name.substring(1)}</span>
                        {selectedAccent === accent.name && (
                          <span className="absolute top-1 right-1 bg-white/20 p-0.5 rounded-full">
                            <Check className="w-2 h-2 text-white" />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Progress dots & Controls */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-800/60" id="onboarding-footer">
          <div className="flex gap-1.5" id="onb-dots-container">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step ? "w-6 bg-indigo-500" : "w-1.5 bg-slate-700"
                }`}
                id={`onb-dot-${i}`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            disabled={isSynthesizing}
            className={`cursor-pointer px-6 py-2.5 rounded-xl font-semibold text-sm tracking-tight transition-all duration-300 flex items-center gap-1.5 hover:shadow-lg disabled:opacity-50 ${
              step === steps.length - 1
                ? `${currentAccent.bg} text-white shadow shadow-black/10`
                : "bg-slate-800 hover:bg-slate-700 text-slate-100"
            }`}
            id="onb-next-complete-btn"
          >
            {isSynthesizing ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Cooking Room...
              </>
            ) : step === steps.length - 1 ? (
              <>
                Initialize Space
                <FolderHeart className="w-4 h-4 ml-0.5" />
              </>
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
