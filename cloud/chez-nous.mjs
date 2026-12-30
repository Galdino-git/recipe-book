// Keep the original host available for installed clients and their passkeys.
// The service binding forwards the request URL and streams APK downloads.
export default {
  async fetch(request, env) {
    return await env.APP.fetch(request);
  },
};
