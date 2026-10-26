// Must be imported before anything touches Cesium: tells it where its workers and assets live.
declare const __CESIUM_BASE_URL__: string;
(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = __CESIUM_BASE_URL__;
