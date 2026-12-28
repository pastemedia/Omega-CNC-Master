; ATmega328P on an isolated fixture, factory clock. Only PB5 is an output.
; PB1, PB2 and PB4 use pull-ups. Any low input lights the PB5 indicator.
.text
    sbi 4,5
    ldi r16,0x16
    out 5,r16
sample:
    in r17,3
    andi r17,0x16
    cpi r17,0x16
    breq inactive
    sbi 5,5
    rjmp sample
inactive:
    cbi 5,5
    rjmp sample
