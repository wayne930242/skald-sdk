import icons from "@skald/sheet-sdk/data/game-icons/icons.json";
import { packFolders } from "../../../lib/pack-folders";
import { PreviewerPack } from "../../../lib/previewer-pack";

export default function PackPage() {
  return <PreviewerPack iconNames={Object.keys(icons)} folders={packFolders()} />;
}
