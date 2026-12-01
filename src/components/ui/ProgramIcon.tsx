import { useState } from "react";
import { BookOpen as BookOpenIcon } from "@phosphor-icons/react/dist/csr/BookOpen";
import { Calculator as CalculatorIcon } from "@phosphor-icons/react/dist/csr/Calculator";
import { Flask as FlaskIcon } from "@phosphor-icons/react/dist/csr/Flask";
import { Headset as HeadsetIcon } from "@phosphor-icons/react/dist/csr/Headset";
import { Stack as StackIcon } from "@phosphor-icons/react/dist/csr/Stack";
import { UserCircle as UserCircleIcon } from "@phosphor-icons/react/dist/csr/UserCircle";
import type { IconProps } from "@phosphor-icons/react";
import type { ComponentType } from "react";
import type { Program, ProgramIconKey } from "../../types";

const ICONS: Record<ProgramIconKey, ComponentType<IconProps>> = {
  sispar: UserCircleIcon,
  alen: FlaskIcon,
  mesa: HeadsetIcon,
  almera: StackIcon,
  book: BookOpenIcon,
  calculator: CalculatorIcon,
};

const PROGRAM_IMAGES: Record<string, string> = {
  sispar: `${import.meta.env.BASE_URL}img/sispar.png`,
  almera: `${import.meta.env.BASE_URL}img/alen.png`,
  mesa: `${import.meta.env.BASE_URL}img/mesa.svg`,
  "mesa-ayudas": `${import.meta.env.BASE_URL}img/mesa.svg`,
  "mesa-de-ayudas": `${import.meta.env.BASE_URL}img/mesa.svg`,
};

interface ProgramIconProps {
  program: Program;
  size?: number;
}

function ProgramImage({ program, imageUrl, size }: { program: Program; imageUrl: string; size: number }) {
  const [failed, setFailed] = useState(false);
  const Icon = ICONS[program.icon];

  if (failed) return <Icon size={size} weight="duotone" aria-hidden="true" />;
  return (
    <img
      src={imageUrl}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export function ProgramIcon({ program, size = 26 }: ProgramIconProps) {
  const Icon = ICONS[program.icon];
  const imageUrl = PROGRAM_IMAGES[program.id.trim().toLowerCase()] ?? program.imageUrl;

  return imageUrl
    ? <ProgramImage key={imageUrl} program={program} imageUrl={imageUrl} size={size} />
    : <Icon size={size} weight="duotone" aria-hidden="true" />;
}
