Pod::Spec.new do |s|
  s.name           = 'VideoCut'
  s.version        = '1.0.0'
  s.summary        = 'Cuts a video on the phone'
  s.description    = 'Keeps one part of a video and makes it smaller'
  s.author         = 'Tact'
  s.homepage       = 'https://tact.dating'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.swift"
end
