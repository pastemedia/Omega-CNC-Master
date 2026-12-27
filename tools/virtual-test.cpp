// Exercise a generated sketch without an Arduino core or physical device.
#include <cassert>
#include <string>
struct Console {
    char key;
    std::string log;
    void begin(int) {}
    bool available(){ return true; }
    char read(){ return key; }
    void println(const char *s){ log+=s; log+='\n'; }
} Serial;
#include "carrier5.ino"
int main(){
    setup();
    for(auto key:std::string("X!X!")){
        Serial.key=key;
        loop();
    }
    assert(Serial.log.find("LIMIT\nSTOP\nSTOP\nREADY\nX virtual pulse")==0);
}
