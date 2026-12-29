# ML Kit discovers registrars from manifest metadata and instantiates them by reflection.
-keep class com.google.mlkit.**Registrar { public <init>(); }
-keep class com.google.mlkit.** implements com.google.firebase.components.ComponentRegistrar { *; }
-keepclasseswithmembernames,includedescriptorclasses class * { native <methods>; }
