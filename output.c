#include <stdio.h>
#include <stdlib.h>

int main() {
    int num = 0;

    // Start
    scanf("%d", &num);
    if (num > 0) {
        printf("正数\n");
    } else {
        if (num < 0) {
            printf("负数\n");
        } else {
            printf("零\n");
        }
    }
    return 0;
}
