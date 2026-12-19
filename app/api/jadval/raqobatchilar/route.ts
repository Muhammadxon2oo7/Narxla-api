import { api } from "@/server/api";
import { download } from "@/server/download";

export const GET = async () => download(await api.rivalsFile());
