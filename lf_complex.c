#include <stdio.h>
#include <stdlib.h>

int main() {
    int items_count = ITEM_COUNT;
    int idx = 0;
    int status_code = 0;

    onMessage();
    // Start
    for (int idx = 0; idx < items_count; idx++) {
        status_code = _api_users("GET", "/api/users");
        if (status_code == 200) {
            // End
        } else {
            handleElse();
        }
    }
    return 0;
}
