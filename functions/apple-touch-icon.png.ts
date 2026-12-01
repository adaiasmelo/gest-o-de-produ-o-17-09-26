import { serveDynamicPwaIcon, CfIconContext } from "./_pwaIconResponse";

export function onRequestGet(context: CfIconContext): Promise<Response> {
  return serveDynamicPwaIcon(context, "appleTouch180");
}
