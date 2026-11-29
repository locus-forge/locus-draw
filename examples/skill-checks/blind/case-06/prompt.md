# Air monitoring

Help an engineer trace the data in the air monitor. Sensor Hub sends raw samples to Normalizer. Normalizer turns them into calibrated readings and writes those readings to Reading Store. Dashboard reads stored readings from Reading Store. Alert Service receives threshold events directly from Normalizer. Label what each transfer carries and show where data is persisted.
