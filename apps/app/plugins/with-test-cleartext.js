// Plugin do Expo (roda no prebuild, em Node): libera http:// só no APK de teste.
// O Android bloqueia tráfego sem criptografia em builds de release; para testar o APK com a API
// do computador na rede local (http://192.168.x.x:3000), o "run build:android" liga
// OLYMPIA_ALLOW_HTTP. Sem a variável (ou com a API em https), o manifesto fica como está.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withTestCleartext(config) {
  if (process.env.OLYMPIA_ALLOW_HTTP !== '1') return config;
  return withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (application) application.$['android:usesCleartextTraffic'] = 'true';
    return mod;
  });
};
