/* Freestanding analysis image. No startup, vector table or peripheral drivers. */
ENTRY(main)
PHDRS {
  program PT_LOAD FLAGS(5);
  storage PT_LOAD FLAGS(6);
}
SECTIONS {
  .text OMEGA_CODE : {
    *(.literal .literal.*)
    *(.text .text.*)
    *(.rodata .rodata.*)
  } :program
  .bss OMEGA_RAM (NOLOAD) : {
    *(.bss .bss.* .sbss .sbss.* COMMON)
  } :storage
  /DISCARD/ : { *(.comment .note* .ARM.exidx* .ARM.extab* .eh_frame*) }
}
