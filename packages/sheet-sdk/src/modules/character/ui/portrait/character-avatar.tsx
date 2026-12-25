import { characterPicture } from "@skald/dice";
import { Avatar, AvatarFallback, AvatarImage } from "@skald/sheet-sdk/components/ui/avatar";

export function CharacterAvatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const picture = characterPicture({ portrait: src }, name);
  return (
    <Avatar aria-hidden className={className}>
      <AvatarImage src={picture.src ?? undefined} alt="" className="object-cover" />
      <AvatarFallback className="bg-inherit">{picture.initial}</AvatarFallback>
    </Avatar>
  );
}
