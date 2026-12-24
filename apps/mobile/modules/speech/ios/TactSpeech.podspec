Pod::Spec.new do |s|
  s.name           = 'TactSpeech'
  s.version        = '1.0.0'
  s.summary        = 'Writes down what is said, on the phone'
  s.description    = 'Turns the sound of a file into words with their times'
  s.author         = 'Tact'
  s.homepage       = 'https://tact.dating'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.swift"
end
