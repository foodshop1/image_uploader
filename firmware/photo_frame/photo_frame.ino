#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WiFiManager.h>      // "WiFiManager" by tzapu
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7796S.h>  // "Adafruit ST7735 and ST7789 Library"
#include <TJpg_Decoder.h>     // "TJpg_Decoder" by Bodmer

// CHANGE THIS to your Vercel address
#define IMAGE_URL "https://imageuploader-one.vercel.app/api/latest"

#define TFT_CS      10
#define TFT_DC       9
#define TFT_RST      8
#define BOOT_BUTTON  0

const char*    SETUP_NAME    = "PhotoFrame-Setup";
const uint32_t CHECK_EVERY   = 5UL * 60UL * 1000UL;   // 5 minutes
const uint32_t RETRY_EVERY   = 30UL * 1000UL;         // after a failure
const size_t   MAX_JPG_BYTES = 200 * 1024;

Adafruit_ST7796S tft(TFT_CS, TFT_DC, TFT_RST);
String   lastEtag;            // tag of the photo on screen
uint32_t nextCheck = 0;
uint32_t buttonDownSince = 0;

// Holds the downloaded photo in memory
class BufStream : public Stream {
 public:
  BufStream(uint8_t* buffer, size_t capacity) : buf(buffer), cap(capacity) {}
  size_t write(uint8_t c) override { return write(&c, 1); }
  size_t write(const uint8_t* data, size_t n) override {
    if (len + n > cap) return 0;
    memcpy(buf + len, data, n);
    len += n;
    return n;
  }
  int available() override { return 0; }
  int read() override { return -1; }
  int peek() override { return -1; }
  uint8_t* buf;
  size_t cap;
  size_t len = 0;
};

bool drawBlock(int16_t x, int16_t y, uint16_t w, uint16_t h, uint16_t* bitmap) {
  if (y >= tft.height()) return false;
  tft.drawRGBBitmap(x, y, bitmap, w, h);
  return true;
}

void showText(const char* text) {
  tft.fillScreen(ST77XX_BLACK);
  tft.setTextSize(2);
  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(0, 20);
  tft.println(text);
}

void showSetupScreen(WiFiManager*) {
  showText("Set up WiFi:\n\n"
           "1. On your phone,\n"
           "   join the WiFi\n"
           "   PhotoFrame-Setup\n"
           "2. Pick your home\n"
           "   WiFi and type\n"
           "   its password\n\n"
           "No page? Open\n"
           "192.168.4.1");
}

void checkForImage() {
  nextCheck = millis() + RETRY_EVERY;

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi lost, reconnecting");
    WiFi.reconnect();
    return;                   // keep the current photo on screen
  }

  WiFiClientSecure client;
  client.setInsecure();       // skips certificate check

  HTTPClient http;
  http.begin(client, IMAGE_URL);
  http.setTimeout(15000);
  const char* keys[] = {"ETag"};
  http.collectHeaders(keys, 1);
  if (lastEtag.length()) http.addHeader("If-None-Match", lastEtag);

  int code = http.GET();
  Serial.printf("Server said %d\n", code);

  if (code == 304) {          // nothing new
    nextCheck = millis() + CHECK_EVERY;
    http.end();
    return;
  }
  if (code != 200) {
    if (lastEtag.length() == 0) showText("Waiting for photo");
    http.end();
    return;
  }

  uint8_t* buf = (uint8_t*)ps_malloc(MAX_JPG_BYTES);
  if (!buf) buf = (uint8_t*)malloc(MAX_JPG_BYTES);
  if (!buf) {
    Serial.println("Out of memory");
    http.end();
    return;
  }

  BufStream out(buf, MAX_JPG_BYTES);
  int written = http.writeToStream(&out);
  String newTag = http.header("ETag");
  http.end();

  if (written > 0) {
    tft.fillScreen(ST77XX_BLACK);   // clear old text and pictures
    TJpgDec.drawJpg(0, 0, buf, out.len);
    lastEtag = newTag;
    nextCheck = millis() + CHECK_EVERY;
  } else {
    Serial.println("Download failed");
  }
  free(buf);
}

// Hold BOOT for 3 seconds while running to forget the saved WiFi
void checkResetButton() {
  if (digitalRead(BOOT_BUTTON) == HIGH) {
    buttonDownSince = 0;
    return;
  }
  if (buttonDownSince == 0) buttonDownSince = millis();
  if (millis() - buttonDownSince > 3000) {
    showText("WiFi forgotten.\nRestarting...");
    WiFiManager wm;
    wm.resetSettings();
    delay(1000);
    ESP.restart();
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(BOOT_BUTTON, INPUT_PULLUP);

  SPI.begin(12, 13, 11, 10);  // SCK, MISO, MOSI, CS
  tft.init(320, 480, 0, 0, ST7796S_BGR);
  tft.setRotation(0);

  TJpgDec.setJpgScale(1);
  TJpgDec.setSwapBytes(false);
  TJpgDec.setCallback(drawBlock);

  showText("Connecting...");

  WiFi.mode(WIFI_STA);
  WiFiManager wm;
  wm.setAPCallback(showSetupScreen);
  wm.setConnectTimeout(20);
  wm.setConfigPortalTimeout(180);
  if (!wm.autoConnect(SETUP_NAME)) ESP.restart();  // try saved WiFi again

  showText("Connected!");
}

void loop() {
  checkResetButton();
  if ((int32_t)(millis() - nextCheck) >= 0) checkForImage();
  delay(50);
}
