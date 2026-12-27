Pod::Spec.new do |s|
  s.name           = 'SameFace'
  s.version        = '1.0.0'
  s.summary        = 'Compares faces on the phone'
  s.description    = 'Says which photos show the person who looks into the camera'
  s.author         = 'Tact'
  s.homepage       = 'https://tact.dating'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.swift"
end
