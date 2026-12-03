/**
 * Central icon module.
 *
 * All UI iconography comes from `react-icons` (Lucide set, plus the coloured
 * Google mark). Wrapping them here keeps `aria-hidden`, sizing and the icon
 * choice consistent across the app, and gives a single place to swap sets later.
 *
 * The only bespoke SVG is the Margo brand mark — logos are identity assets,
 * not generic iconography.
 */

import { FcGoogle } from "react-icons/fc";
import {
  LuArrowUp,
  LuBookOpen,
  LuBot,
  LuCheck,
  LuCircleAlert,
  LuCircleCheck,
  LuCode,
  LuEye,
  LuEyeOff,
  LuFileText,
  LuGlobe,
  LuLoaderCircle,
  LuLock,
  LuSparkles,
  LuTrendingUp,
} from "react-icons/lu";

type IconProps = {
  className?: string;
};

/* -------------------------------------------------------------------------- */
/* Lucide icons                                                               */
/* -------------------------------------------------------------------------- */

export function SparklesIcon({ className }: IconProps) {
  return <LuSparkles className={className} aria-hidden="true" />;
}

export function EyeIcon({ className }: IconProps) {
  return <LuEye className={className} aria-hidden="true" />;
}

export function EyeOffIcon({ className }: IconProps) {
  return <LuEyeOff className={className} aria-hidden="true" />;
}

export function CheckIcon({ className }: IconProps) {
  return <LuCheck className={className} aria-hidden="true" />;
}

export function CircleCheckIcon({ className }: IconProps) {
  return <LuCircleCheck className={className} aria-hidden="true" />;
}

export function AlertCircleIcon({ className }: IconProps) {
  return <LuCircleAlert className={className} aria-hidden="true" />;
}

export function LockIcon({ className }: IconProps) {
  return <LuLock className={className} aria-hidden="true" />;
}

export function DocumentIcon({ className }: IconProps) {
  return <LuFileText className={className} aria-hidden="true" />;
}

export function ArrowUpIcon({ className }: IconProps) {
  return <LuArrowUp className={className} aria-hidden="true" />;
}

export function BotIcon({ className }: IconProps) {
  return <LuBot className={className} aria-hidden="true" />;
}

export function GlobeIcon({ className }: IconProps) {
  return <LuGlobe className={className} aria-hidden="true" />;
}

export function BookOpenIcon({ className }: IconProps) {
  return <LuBookOpen className={className} aria-hidden="true" />;
}

export function CodeIcon({ className }: IconProps) {
  return <LuCode className={className} aria-hidden="true" />;
}

export function TrendingUpIcon({ className }: IconProps) {
  return <LuTrendingUp className={className} aria-hidden="true" />;
}

export function Spinner({ className }: IconProps) {
  return (
    <LuLoaderCircle
      className={`animate-spin ${className ?? ""}`}
      aria-hidden="true"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Brand marks                                                                */
/* -------------------------------------------------------------------------- */

export function GoogleIcon({ className }: IconProps) {
  return <FcGoogle className={className} />;
}
